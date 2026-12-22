/** Citer home page: the Topic list of the on-screen conversation, its archive, and the empty state. */
import { useEffect, useState, type KeyboardEvent } from 'react'
import type { TopicSummary } from '../../shared/protocol.ts'
import type { HomeTabProps } from './home-tab.tsx'
import mascot from '../../../assets/citeciter-mascot.png'
import { relativeAge } from '../model.ts'
import type { TopicListSnapshot } from '../topic-feed.ts'
import { Button, IconButton, Segmented, TextInput } from '../ui/controls.tsx'
import { BookIcon, PlusIcon } from '../ui/icons.tsx'
import css from './home-page.module.css'

/** What the tab body hands the page. */
export type HomePageProps = Pick<HomeTabProps,
  'useTopics' | 'useArchived' | 'useRenameRequest' | 'useContextMenu' | 'renderFactorySlot'
  | 'openTopic' | 'newTopic' | 'openLibrary' | 'rename' | 'HomeCard' | 't'> & { readonly sourceId: string }

type ListProps = HomePageProps & {
  readonly snapshot: TopicListSnapshot
  readonly archived: boolean
  readonly renaming: string | undefined
  readonly setRenaming: (topicId: string | undefined) => void
}

function RenameField({ topic, rename, setRenaming, t }: Pick<ListProps, 'rename' | 'setRenaming' | 't'> & { readonly topic: TopicSummary }) {
  const [value, setValue] = useState(topic.title)
  const commit = (): void => {
    setRenaming(undefined)
    const title = value.trim()
    if (title !== '' && title !== topic.title) void rename(topic.topicId, title)
  }
  const keys = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') commit()
    else if (event.key === 'Escape') {
      event.stopPropagation()
      setRenaming(undefined)
    }
  }
  return (
    <div className={css.renaming}>
      <TextInput
        className={css.renameInput}
        aria-label={t('home.renameLabel')}
        value={value}
        maxLength={200}
        // The field replaces the row the user chose to rename, so it takes focus at once.
        autoFocus
        onChange={(event) => { setValue(event.target.value) }}
        onKeyDown={keys}
        onBlur={commit}
      />
    </div>
  )
}

function TopicRow(props: ListProps & { readonly topic: TopicSummary; readonly now: number }) {
  const { topic, now, sourceId, useContextMenu, renderFactorySlot, openTopic, t } = props
  const { getTriggerProps } = useContextMenu()
  const target = {
    kind: 'citeciterTopic' as const,
    value: { topicId: topic.topicId, sourceId, title: topic.title, archived: topic.archived, surface: 'home' as const },
  }
  const age = relativeAge(now, topic.updatedAt)
  const state = topic.attention ? 'attention' : topic.running ? 'running' : undefined
  return (
    <li className={css.row} data-citeciter-topic-row={topic.topicId}>
      {props.renaming === topic.topicId
        ? <RenameField topic={topic} rename={props.rename} setRenaming={props.setRenaming} t={t} />
        : (
          <button type="button" className={css.rowMain} {...getTriggerProps(target)} onClick={() => { openTopic(topic.topicId) }}>
            <span className={css.rowLine}>
              {state !== undefined && <span className={`${css.dot} ${css[state]}`} aria-hidden="true" />}
              <span className={css.rowTitle}>{topic.title.trim() === '' ? t('topic.untitled') : topic.title}</span>
            </span>
            <span className={css.rowMeta}>
              <span>{state === 'attention' ? t('home.attention') : state === 'running' ? t('home.running') : t(age.key, { count: age.count })}</span>
              {topic.lecture !== undefined && topic.lecture.beats > 0 && <span className={css.badge}>{t('home.beats', { count: topic.lecture.beats })}</span>}
              {topic.document !== undefined && <span className={css.badge}>{topic.document.title}</span>}
              {topic.modelSelectionRequired === true && <span className={css.badge}>{t('home.chooseModel')}</span>}
            </span>
          </button>
        )}
      {renderFactorySlot('contextMenu.button', { target, label: t('home.more', { title: topic.title }), size: 'row' })}
    </li>
  )
}

function TopicList(props: ListProps) {
  const { snapshot, archived, t } = props
  if (snapshot.failure !== undefined) return <p className={css.status} role="alert">{t('home.failed', { message: snapshot.failure })}</p>
  if (!snapshot.topics.loaded) return <p className={css.status}>{t('home.loading')}</p>
  const topics = snapshot.topics.topics.filter(topic => topic.archived === archived)
  if (topics.length === 0) {
    if (archived) return <p className={css.status}>{t('home.emptyArchived')}</p>
    return (
      <div className={css.empty} data-citeciter-empty="">
        <img className={css.emptyMark} src={mascot} alt="" />
        <p className={css.emptyText}>{t('home.empty')}</p>
        <div className={css.emptyActions}>
          <Button variant="outline" size="sm" icon={<PlusIcon />} onClick={props.newTopic}>{t('home.new')}</Button>
          <Button variant="outline" size="sm" icon={<BookIcon />} onClick={props.openLibrary}>{t('home.library')}</Button>
        </div>
      </div>
    )
  }
  const now = Date.now()
  return (
    <ul className={css.list} aria-label={t(archived ? 'home.archivedTab' : 'home.active')}>
      {topics.map(topic => <TopicRow key={topic.topicId} {...props} topic={topic} now={now} />)}
    </ul>
  )
}

/** The archive opens its own stream only while shown. */
function ArchivedList(props: Omit<ListProps, 'snapshot' | 'archived'>) {
  const snapshot = props.useArchived(value => value)
  return <TopicList {...props} snapshot={snapshot} archived />
}

function ActiveList(props: Omit<ListProps, 'snapshot' | 'archived'>) {
  const snapshot = props.useTopics(value => value)
  return <TopicList {...props} snapshot={snapshot} archived={false} />
}

/**
 * Home page.
 * @param props - the source's Topic lists, menu bindings and verbs.
 * @returns the page.
 */
export default function HomePage(props: HomePageProps) {
  const { t } = props
  const [view, setView] = useState<'active' | 'archived'>('active')
  const [renaming, setRenaming] = useState<string | undefined>(undefined)
  const request = props.useRenameRequest(value => value)
  useEffect(() => {
    if (request !== null) setRenaming(request.topicId)
  }, [request])
  const listProps = { ...props, renaming, setRenaming }
  return (
    <div className={css.frame}>
      <div className={css.page} data-citeciter-home="">
        <header className={css.header}>
          <img className={css.mark} src={mascot} alt="" />
          <h2 className={css.title}>{t('home.title')}</h2>
          <div className={css.tools}>
            <IconButton label={t('home.library')} icon={<BookIcon />} onClick={props.openLibrary} />
            <Button size="sm" icon={<PlusIcon />} onClick={props.newTopic}>{t('home.new')}</Button>
          </div>
        </header>
        <Segmented
          className={css.filter}
          label={t('home.filter')}
          value={view}
          options={[{ value: 'active', label: t('home.active') }, { value: 'archived', label: t('home.archivedTab') }]}
          onChange={setView}
        />
        {props.HomeCard !== undefined && <props.HomeCard sourceId={props.sourceId} />}
        {view === 'active' ? <ActiveList {...listProps} /> : <ArchivedList {...listProps} />}
      </div>
    </div>
  )
}
