/** Topic chrome and starter rows, independent of the transcript and draft editor. */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TopicSummary } from '../../shared/protocol.ts'
import type { BoardAnchor } from '../board/board-placement.ts'
import type { DraftIndex, DraftMarker } from '../drafts.ts'
import type { TopicListSnapshot } from '../topic-feed.ts'
import mascot from '../../../assets/citeciter-mascot.png'
import { elapsedTime, matchingTopics, relativeAge } from './presentation.ts'
import { Button, IconButton, Tooltip, type Portal } from '../ui/controls.tsx'
import { BoardIcon, BookIcon, ChevronDownIcon, ExplainIcon, PlusIcon } from '../ui/icons.tsx'
import { BackIcon, CheckIcon, InsertIcon, QuizIcon, SearchIcon } from './icons.tsx'
import { Activity, RunState, TopicFilter, turnsLabel } from './filter.tsx'
import css from './topic.module.css'

/** Snapshot and source-scoped callbacks carried across the Topic's SessionProvider. */
export interface TopicView {
  readonly hasAnswer: boolean
  openLibrary(): void
  readonly followUps: boolean
  readonly context: boolean
  readonly toggleContext: (() => void) | undefined
  readonly title: string
  readonly topicId: string
  readonly source: string
  readonly visible: boolean
  readonly row: TopicSummary | undefined
  readonly catalog: TopicListSnapshot
  readonly drafts: DraftIndex
  observeDraft(topicId: string, marker: DraftMarker | undefined, edited: boolean): void
  readonly portal: Portal
  readonly menu: ReactNode
  readonly notices: ReactNode
  readonly t: TranslateNS<'citeciter'>
  readonly jump: (() => void) | undefined
  openTopic(topicId: string): void
  starter(prompt: string): void
  back(): void
  newTopic(): void
  board(anchor?: BoardAnchor): void
}

function Switcher({ view }: { view: TopicView }) {
  const { t, title, catalog, topicId, visible } = view
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [archived, setArchived] = useState(view.row?.archived ?? false)
  const rows = open ? matchingTopics(catalog.topics.topics, archived, query).filter(row => !row.deletionPending) : []
  useEffect(() => { if (!visible) panel.current?.hidePopover() }, [visible])
  const choose = (action: () => void): void => {
    panel.current?.hidePopover()
    action()
  }
  return <>
    <button type="button" className={css.switcher} ref={trigger} popoverTarget={id} aria-label={`${t('topic.switch')}: ${title}`}
      aria-expanded={open} aria-haspopup="dialog">
      <span>{title}</span><ChevronDownIcon />
    </button>
    <div ref={panel} id={id} role="dialog" aria-label={t('topic.switch')} popover="auto" className={css.picker}
      onBeforeToggle={event => {
        if (event.newState !== 'open') return
        const rect = trigger.current?.getBoundingClientRect()
        if (rect === undefined) return
        event.currentTarget.style.setProperty('--citer-picker-x', `${rect.left}px`)
        event.currentTarget.style.setProperty('--citer-picker-y', `${rect.bottom + 4}px`)
        setQuery('')
        setArchived(view.row?.archived ?? false)
      }}
      onToggle={event => { setOpen(event.newState === 'open') }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement && rows[0] !== undefined) {
          event.preventDefault()
          const first = rows[0]
          choose(() => { view.openTopic(first.topicId) })
        }
      }}>
      {open && <>
        <TopicFilter t={t} archived={archived} setArchived={setArchived} query={query} setQuery={setQuery} focus />
        <div className={css.results}>
          {catalog.failure !== undefined ? <p role="alert">{t('home.failed', { message: catalog.failure })}</p>
            : rows.length === 0 ? <p>{t(!catalog.topics.loaded ? 'home.loading' : query.trim() ? 'home.noMatches' : archived ? 'home.emptyArchived' : 'home.emptyTitle')}</p>
            : rows.map(row => <button key={row.topicId} type="button" className={css.match} aria-current={row.topicId === topicId}
                onClick={() => { choose(() => { view.openTopic(row.topicId) }) }}>
                <span>{row.title.trim() || view.drafts.state.getSnapshot().get(row.topicId) || t('topic.untitled')}</span>
                <Activity row={row} t={t} />
                {row.topicId === topicId && <CheckIcon />}
              </button>)}
        </div>
        <Button size="sm" icon={<PlusIcon />} onClick={() => { choose(view.newTopic) }}>{t('home.new')}</Button>
      </>}
    </div>
  </>
}

function Facts({ view, tokens, blank }: { view: TopicView; tokens: number; blank: boolean }) {
  const { row, t, jump } = view
  if (row === undefined) return null
  const age = relativeAge(Date.now(), row.createdAt)
  const origin = t('topic.source', { title: view.source })
  const turns = row.turns ?? 0
  return <div className={css.caption} data-has-turns={turns > 0}>
    <span className={css.started}>{t('topic.started', { time: t(age.key, { count: age.count }) })}</span>
    {turns > 0 && <><span className={css.turns}>{turnsLabel(turns, t)}</span>
      <span className={css.duration}>{t('topic.duration', { time: elapsedTime(row.createdAt, row.updatedAt) })}</span></>}
    <RunState row={row} t={t} />
    {tokens > 0 && (view.toggleContext && !blank
      ? <button type="button" className={css.usage} onClick={view.toggleContext} title={t(view.context ? 'topic.chat' : 'topic.context')}>{t('topic.usage', { count: tokens.toLocaleString() })}</button>
      : <span className={css.tokens}>{t('topic.usage', { count: tokens.toLocaleString() })}</span>)}
    {jump !== undefined ? <button type="button" className={css.source} onClick={jump}><span>{origin}</span> ↗</button>
      : !blank && <span className={css.source}>{origin}</span>}
  </div>
}

export function TopicBar({ view, tokens, blank }: { view: TopicView; tokens: number; blank: boolean }) {
  const bar = useRef<HTMLElement>(null)
  const { t, portal, row } = view
  const hasBoard = (row?.lecture?.beats ?? 0) > 0
  return <header ref={bar} className={css.header} data-citeciter-bar="">
    <div className={css.bar}>
      {view.context ? <Button size="sm" icon={<BackIcon />} onClick={view.toggleContext}>{t('topic.chat')}</Button>
        : <IconButton icon={<BackIcon />} portal={portal} label={t('topic.back')} onClick={view.back} />}
      <Switcher view={view} />
      <div className={css.actions}>
        {hasBoard && <Tooltip portal={portal} label={t('menu.board')}>
          <Button size="sm" icon={<BoardIcon />} aria-label={t('menu.board')} className={css.board}
            onClick={() => { view.board(bar.current?.getBoundingClientRect()) }}><span>{t('menu.boardLabel')}</span></Button>
        </Tooltip>}
        <Button size="sm" className={css.newTopic} icon={<PlusIcon />} aria-label={t('home.new')} onClick={view.newTopic}><span>{t('home.new')}</span></Button>
        <span className={css.more}>{view.menu}</span>
      </div>
    </div>
    <Facts view={view} tokens={tokens} blank={blank} />
  </header>
}

const starters = [ ['explain', ExplainIcon], ['board', BoardIcon], ['check', SearchIcon], ['quiz', QuizIcon] ] as const

/** Starters only edit the native draft. They never resolve a preset, even a preset configured to send. */
export function Starters({ view }: { view: TopicView }) {
  const { t } = view
  return <div className={css.intro} data-citeciter-starters="">
    <div className={css.starters}>
      <img src={mascot} alt="" />
      <h3>{t('topic.purpose')}</h3>
      <p>{t('topic.source', { title: view.source })}</p>
      <div className={css.suggestions}>
        {view.row?.code ? <button type="button" onClick={() => view.starter(t('changes.draft'))}>
          <BoardIcon /><span>{t('changes.explain')}</span><InsertIcon />
        </button> : view.hasAnswer ? starters.map(([key, Icon]) => <button type="button" key={key} onClick={() => { view.starter(t(`topic.prompt.${key}`)) }}>
          <Icon /><span>{t(`topic.starter.${key}`)}</span><InsertIcon />
        </button>) : <>
          <button type="button" onClick={() => view.starter(t('starter.projectDraft'))}><ExplainIcon /><span>{t('starter.project')}</span><InsertIcon /></button>
          <button type="button" onClick={() => view.starter(t('starter.conceptDraft'))}><BoardIcon /><span>{t('starter.concept')}</span><InsertIcon /></button>
          <button type="button" onClick={view.openLibrary}><BookIcon /><span>{t('starter.library')}</span></button>
        </>}
      </div>
    </div>
  </div>
}
