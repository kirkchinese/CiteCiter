/** Citer home: a single column of this conversation's Topics, with a searchable archive. */
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import type { TopicSummary } from '../../shared/protocol.ts'
import type { HomeProps } from './home-tab.tsx'
import { besideConversation, catalogTokens, matchingTopics } from '../topic/presentation.ts'
import { WorkspaceFocus } from './focus.tsx'
import { TopicFilter, Activity, type FilterProps } from '../topic/filter.tsx'
import { Button, IconButton, TextInput, type Portal } from '../ui/controls.tsx'
import { BoardIcon, BookIcon, PlusIcon, CiterIcon } from '../ui/icons.tsx'
import css from './home-page.module.css'

type HomePageProps = HomeProps & FilterProps
type RowProps = HomePageProps & {
  readonly topic: TopicSummary
  readonly draft: string | undefined
  readonly portal: Portal
  readonly renaming: string | undefined
  readonly setRenaming: (topicId: string | undefined) => void
}

function RenameField({ topic, rename, setRenaming, t }: RowProps) {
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
  return <TextInput className={css.renaming} aria-label={t('home.renameLabel')} value={value} maxLength={200} autoFocus
    onChange={event => { setValue(event.target.value) }} onKeyDown={keys} onBlur={commit} />
}

/** Once any files may be gone, Retry is the only available action. */
function DeletionRow({ topic, retryDeletion, t }: Pick<RowProps, 'topic' | 'retryDeletion' | 't'>) {
  const [busy, setBusy] = useState(false)
  return <li className={css.row} data-citeciter-topic-row={topic.topicId}>
    <div className={css.pending}>
      <span className={css.rowTitle}>{topic.title.trim() || t('topic.untitled')}</span>
      <span>{t('home.deletionPending')}</span>
    </div>
    <Button size="sm" variant="outline" disabled={busy} onClick={() => {
      setBusy(true)
      void retryDeletion(topic.topicId).finally(() => { setBusy(false) })
    }}>{t('home.retry')}</Button>
  </li>
}

function TopicRow(props: RowProps) {
  const { topic, sessionId, portal, useContextMenu, renderFactorySlot, openTopic, t } = props
  const { getTriggerProps } = useContextMenu()
  const title = topic.title.trim() || t('topic.untitled')
  const target = {
    kind: 'citeciterTopic' as const,
    value: { topicId: topic.topicId, sourceId: sessionId, title: topic.title, archived: topic.archived, surface: 'home' as const },
  }
  const excerpt = props.draft || topic.quote?.excerpt || topic.document?.title
  return <li className={css.row} data-citeciter-topic-row={topic.topicId}>
    {props.renaming === topic.topicId ? <RenameField {...props} /> : (
      <button type="button" className={css.rowMain} {...getTriggerProps(target)} onClick={() => { openTopic(topic.topicId) }}>
        <span className={css.rowTitle}>{props.draft !== undefined && <span className={css.draft}>{t('home.draft')}</span>}{title}</span>
        {excerpt !== undefined && excerpt !== title && <span className={css.excerpt}>{excerpt}</span>}
        <Activity row={topic} t={t} />
      </button>
    )}
    {topic.lecture !== undefined && topic.lecture.beats > 0 && <IconButton portal={portal} label={t('menu.board')} icon={<BoardIcon />}
      onClick={() => { props.openBoard(topic.topicId) }} />}
    {renderFactorySlot('contextMenu.button', { target, label: t('home.more', { title }), size: 'row' })}
  </li>
}

export default function HomePage(props: HomePageProps) {
  const { t, archived, query, HomeCard, profile } = props
  const [renaming, setRenaming] = useState<string>()
  const request = props.useRenameRequest(value => value)
  const previous = useRef(request)
  useEffect(() => {
    if (request !== null && request !== previous.current) setRenaming(request.topicId)
    previous.current = request
  }, [request])
  const snapshot = props.useTopics(value => value)
  const markers = useSyncExternalStore(props.drafts.state.subscribe, props.drafts.state.getSnapshot)
  const { tab } = props.useTabInfo()
  const own = besideConversation(snapshot.topics.topics)
  const topics = matchingTopics(own, archived, query)
  const usage = catalogTokens(own)
  const portal = props.useDocumentPortal()
  const content = () => {
    if (snapshot.failure !== undefined) return <p className={css.status} role="alert">{t('home.failed', { message: snapshot.failure })}</p>
    if (!snapshot.topics.loaded) return <p className={css.status}>{t('home.loading')}</p>
    if (topics.length !== 0) return (
      <ul className={css.list} aria-label={t(archived ? 'home.archivedTab' : 'home.active')}>
        {topics.map(topic => topic.deletionPending ? <DeletionRow key={topic.topicId} topic={topic} retryDeletion={props.retryDeletion} t={t} />
          : <TopicRow key={topic.topicId} {...props} topic={topic} portal={portal}
          draft={topic.turns === 0 && !topic.archived ? markers.get(topic.topicId) ?? undefined : undefined} renaming={renaming} setRenaming={setRenaming} />)}
      </ul>
    )
    if (query.trim() !== '') return <div className={css.status}>{t('home.noMatches')} <Button size="sm" onClick={() => { props.setQuery('') }}>{t('home.clear')}</Button></div>
    if (archived) return <p className={css.status}>{t('home.emptyArchived')}</p>
    return <div className={css.empty} data-citeciter-empty="">
      <CiterIcon size={28} />
      <h3>{t('home.emptyTitle')}</h3>
      <p>{t('home.empty')}</p>
    </div>
  }
  return <div className={css.frame}>
    <div className={css.page} data-citeciter-home="">
      <header className={css.header}>
        <h2>{t('home.active')}</h2>
        <Button size="sm" icon={<BookIcon />} onClick={props.openLibrary}>{t('home.library')}</Button>
        <Button size="sm" variant="primary" icon={<PlusIcon />} onClick={props.newTopic}>{t('home.new')}</Button>
      </header>
      {usage && <div className={css.usage}>{t(usage.partial ? 'home.knownTokens' : 'home.totalTokens', { count: usage.total.toLocaleString() })}</div>}
      <WorkspaceFocus profile={profile} t={t} visible={tab.visible} landing="list" />
      {HomeCard !== undefined && <HomeCard sourceId={props.sessionId} />}
      <TopicFilter {...props} />
      {content()}
    </div>
  </div>
}
