/** Citer home page: identity header and the Topic list of the on-screen conversation. */
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import mascot from '../../../assets/citeciter-mascot.png'
import type { TopicListSnapshot } from '../topic-feed.ts'
import styles from './home-page.module.css'

/** Snapshot and translator from the tab body. */
export interface HomePageProps {
  readonly snapshot: TopicListSnapshot
  readonly t: TranslateNS<'citeciter'>
}

function Body({ snapshot, t }: HomePageProps) {
  if (snapshot.failure !== undefined) return <p className={styles.status}>{t('home.failed', { message: snapshot.failure })}</p>
  if (!snapshot.topics.loaded) return <p className={styles.status}>{t('home.loading')}</p>
  if (snapshot.topics.topics.length === 0) return <p className={styles.status} data-citeciter-empty="">{t('home.empty')}</p>
  return (
    <ul className={styles.list}>
      {snapshot.topics.topics.map(topic => (
        <li key={topic.topicId} className={styles.row}>
          <span className={styles.rowTitle}>{topic.title}</span>
          {topic.archived ? <span className={styles.badge}>{t('home.archived')}</span> : null}
        </li>
      ))}
    </ul>
  )
}

/**
 * Home page.
 * @param props - Topic list snapshot and translator.
 * @returns the page.
 */
export default function HomePage(props: HomePageProps) {
  return (
    <div className={styles.page} data-citeciter-home="">
      <header className={styles.header}>
        <img className={styles.mascot} src={mascot} alt="" />
        <h2 className={styles.title}>{props.t('home.title')}</h2>
      </header>
      <Body {...props} />
    </div>
  )
}
