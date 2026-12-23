import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TopicSummary } from '../../shared/protocol.ts'
import { relativeAge } from './presentation.ts'
import { Button, TextInput } from '../ui/controls.tsx'
import { ArchiveIcon, SearchIcon } from './icons.tsx'
import css from './topic.module.css'

/** The list and switcher share the same filter controls and semantics. */
export interface FilterProps {
  readonly query: string
  readonly archived: boolean
  readonly t: TranslateNS<'citeciter'>
  setQuery(query: string): void
  setArchived(archived: boolean): void
}

export function TopicFilter({ t, query, setQuery, archived, setArchived, focus = false }: FilterProps & { focus?: boolean }) {
  return <div className={css.filter}>
    <div className={css.search}>
      <SearchIcon />
      <TextInput type="search" className={css.field} aria-label={t('home.search')} placeholder={t('home.search')}
        autoFocus={focus} value={query} onChange={event => { setQuery(event.target.value) }} />
    </div>
    <Button size="sm" icon={<ArchiveIcon />} className={css.archive} aria-pressed={archived}
      aria-label={t('home.archivedTab')} onClick={() => { setArchived(!archived) }}><span>{t('home.archivedTab')}</span></Button>
  </div>
}

export function Activity({ row, t }: { row: TopicSummary; t: FilterProps['t'] }) {
  const age = relativeAge(Date.now(), row.updatedAt)
  return <span className={css.activity}>
    <RunState row={row} t={t} />
    <span>{t(age.key, { count: age.count })}</span>
    {row.turns !== undefined && row.turns > 0 && <span>{turnsLabel(row.turns, t)}</span>}
    {row.tokens !== undefined && <span>{t('topic.usage', { count: row.tokens.toLocaleString() })}</span>}
    {row.modelSelectionRequired && <span className={css.attention}>{t('home.chooseModel')}</span>}
  </span>
}

export function RunState({ row, t }: { row: TopicSummary; t: FilterProps['t'] }) {
  if (row.attention) return <span className={css.attention}>{t('home.attention')}</span>
  return row.running ? <span className={css.running}><i className={css.spinner} aria-hidden="true" />{t('home.running')}</span> : null
}

export function turnsLabel(count: number, t: FilterProps['t']): string {
  return count === 1 ? t('topic.oneTurn') : t('topic.turns', { count })
}
