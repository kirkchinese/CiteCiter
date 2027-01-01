/**
 * Starting 对照代码: which passages, which folder and which model. Nothing is sent before 开始; the plan is asked
 * only while the panel is open.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Button, IconButton } from '../../ui/buttons.tsx'
import { Glyph } from '../../ui/icons.tsx'
import type { PaperFolderList } from '../../../shared/paper.ts'
import type { ReaderT } from '../locale.ts'
import { FAILURES, placePanel, ranges, Where, type Plan, type RunWhere, type StartResult } from './bar.tsx'
import { planLine } from './words.ts'
import type { Row } from './layout.ts'
import css from './paper.module.css'

/** A passage picked in the reader, validated by the Host. */
export interface Picked { selectionId: string; label: string; page: number }
/** `root` is what `folder` is relative to: the source's working folder, or the repository the document lies in. */
export interface CodeRequest { pages: [number, number]; selections?: string[]; folder?: string; root?: 'source' | 'document' }
export type Folders = PaperFolderList
type Choice = 'section' | 'pages' | 'picked'

/** The folder select's value: `root` and `folder` in one string, so both roots can share one list. */
export function folderChoice(value: string): Pick<CodeRequest, 'folder' | 'root'> {
  const document = value.startsWith('document:')
  const folder = value.slice(document ? 9 : 7)
  return { ...folder && { folder }, ...document && { root: 'document' as const } }
}

export interface CodeStartProps {
  t: ReaderT
  id: string
  page: number
  pageCount: number
  rows: readonly Row[]
  folders: Folders
  picked: readonly Picked[]
  clearPicked(): void
  plan(request: CodeRequest, signal: AbortSignal): Promise<Plan>
  start(request: CodeRequest): Promise<StartResult>
  modelName(model: { provider: string; model: string }): string
  /** A comparison of this document is running; another start would only show it again. */
  running: boolean
  /** Where the panel opens: below this element's bottom right. */
  anchor(): Element | null
  /** The comparisons so far, each with its own 显示/隐藏 and 删除. */
  children?: ReactNode
  where: RunWhere
  /** Beside the page on the page's stage: always open; `side` puts it away. Without it the panel is a popover. */
  side?: (() => void) | undefined
}

export function CodeStart(props: CodeStartProps) {
  const { t, picked, folders } = props
  const [shown, setOpen] = useState(false)
  const open = props.side !== undefined || shown
  const options = ranges(props.rows, props.page, props.pageCount)
  const [choice, setChoice] = useState<Choice>(picked.length ? 'picked' : 'section')
  const [from, setFrom] = useState(String(props.page))
  const [to, setTo] = useState(String(props.page))
  const [folder, setFolder] = useState('source:')
  const [plan, setPlan] = useState<Plan | 'busy' | 'failed'>()
  const [problem, setProblem] = useState<StartResult>()
  const [starting, setStarting] = useState(false)
  const custom: [number, number] | undefined = Number.isInteger(+from) && Number.isInteger(+to) && +from >= 1 && +to >= +from && +to <= props.pageCount
    ? [+from, +to] : undefined
  const picks = picked.length ? picked : undefined
  const pickPages = picks ? [Math.min(...picks.map(pick => pick.page)), Math.max(...picks.map(pick => pick.page))] as [number, number] : undefined
  const selected: Choice = choice === 'picked' && !picks ? 'section' : choice === 'section' && !options.section ? 'pages' : choice
  const pages = selected === 'picked' ? pickPages! : selected === 'section' ? options.section! : custom ?? options.page
  const allowed = selected !== 'pages' || !!custom
  const request: CodeRequest = { pages, ...(selected === 'picked' && { selections: picks!.map(pick => pick.selectionId) }), ...folderChoice(folder) }
  const key = JSON.stringify(request)
  useEffect(() => {
    if (!open || !allowed) return
    const controller = new AbortController()
    setPlan('busy')
    props.plan(request, controller.signal).then(value => { if (!controller.signal.aborted) setPlan(value) })
      .catch((_unavailable: unknown) => { if (!controller.signal.aborted) setPlan('failed') })
    return () => controller.abort()
  }, [open, allowed, key])
  const model = plan && typeof plan === 'object' ? plan.model : undefined
  const folderName = request.folder ?? (request.root === 'document' ? folders.document?.root : folders.root) ?? t('workspace')
  const range = (value: [number, number]) => value[0] === value[1] ? t('pageOne', { n: value[0] }) : t('pageRange', { a: value[0], b: value[1] })
  const body = <>
    {picks && <label className={css.choice}>
      <input type="radio" name={props.id} checked={selected === 'picked'} onChange={() => setChoice('picked')} />
      <span>{t('pickedCount', { n: picks.length })}<small>{picks.map(pick => pick.label).join(' · ')}</small></span>
    </label>}
    {options.section && <label className={css.choice}>
      <input type="radio" name={props.id} checked={selected === 'section'} onChange={() => setChoice('section')} />
      <span>{t('runSection')}<small>{options.title ? `${options.title} · ` : ''}{range(options.section)}</small></span>
    </label>}
    <label className={css.choice}>
      <input type="radio" name={props.id} checked={selected === 'pages'} onChange={() => setChoice('pages')} />
      <span>{t('runPages')}<span className={css.span} onClick={() => setChoice('pages')}>
        <input aria-label={t('fromPage')} inputMode="numeric" value={from} onChange={e => setFrom(e.target.value.trim())} />–
        <input aria-label={t('toPage')} inputMode="numeric" value={to} onChange={e => setTo(e.target.value.trim())} />
      </span></span>
    </label>
    <label className={css.folder}>
      <span>{t('codeFolder')}</span>
      <select value={folder} onChange={e => setFolder(e.target.value)}>
        {folders.document ? <>
          {folders.root !== null && <optgroup label={t('folderSource')}>
            <option value="source:">{folders.root}</option>
            {folders.folders.map(path => <option key={path} value={`source:${path}`}>{path}</option>)}
          </optgroup>}
          <optgroup label={t('folderDocument')}>
            <option value="document:">{folders.document.root}</option>
            {folders.document.folders.map(path => <option key={path} value={`document:${path}`}>{path}</option>)}
          </optgroup>
        </> : <>
          <option value="source:">{folders.root ?? t('workspace')}</option>
          {folders.folders.map(path => <option key={path} value={`source:${path}`}>{path}</option>)}
        </>}
      </select>
    </label>
    <Where t={t} where={props.where} />
    <div className={css.facts} aria-live="polite">
      {!allowed ? null : plan === 'busy' || plan === undefined ? <p>{t('estimating')}</p> : plan === 'failed' ? <p>{t('start_failed')}</p> :
        <p>{model ? planLine(t, props.modelName(model), range(pages), folderName) : t('noModel')}</p>}
      <p>{t('codeReads')}</p>
    </div>
    {problem && problem !== 'started' && <p className={css.problem} role="alert">{t(FAILURES[problem])}</p>}
    {props.running && <p className={css.hint}>{t('runBusy')}</p>}
    <div className={css.panelActions}>
      {picks ? <Button size="sm" onClick={props.clearPicked}>{t('clearPicked')}</Button> : <span />}
      <Button size="sm" variant="primary" disabled={starting || props.running || !model || !allowed || props.where.busy} onClick={() => {
        setStarting(true); setProblem(undefined)
        void props.start(request).catch((_failed: unknown) => 'failed' as const).then(result => {
          setStarting(false)
          if (result === 'started') { props.clearPicked(); if (props.side) props.side(); else document.getElementById(props.id)?.hidePopover() }
          else setProblem(result)
        })
      }}>{t(starting ? 'runStarting' : 'codeStart')}</Button>
    </div>
    {props.children}
  </>
  if (props.side) return <section className={css.side} aria-label={t('codeTitle')} data-citer-start="code">
    <div className={css.sideHead}><strong>{t('codeTitle')}</strong><IconButton label={t('close')} icon={<Glyph><path d="M4 4l8 8m0-8-8 8" /></Glyph>} onClick={props.side} /></div>
    <p className={css.about}>{t('codeEmpty')}</p>
    {body}
  </section>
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
    {body}
  </div>
}
