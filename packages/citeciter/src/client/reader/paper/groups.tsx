/**
 * Every set of one kind, newest first, in the 看重点 and 对照代码 panels. Each row shows and deletes only itself, and the
 * delete confirmation names the pages, the count and what else goes, because a shared 删除 once removed the wrong set.
 */
import { useState } from 'react'
import { Button } from '../../ui/buttons.tsx'
import type { PaperSet } from '../../../shared/paper.ts'
import type { ReaderT } from '../locale.ts'
import { pagesLabel } from './words.ts'
import css from './paper.module.css'

const count = (set: PaperSet) => set.kind === 'code' ? set.pairs.length : set.notes.length

export interface GroupsProps {
  t: ReaderT
  /** Sets of one kind, newest first. */
  sets: readonly PaperSet[]
  /** The set on screen, if any. */
  shown: string | undefined
  view(topicId: string | null): void
  remove(topicId: string): Promise<void>
}

export function Groups({ t, sets, shown, view, remove }: GroupsProps) {
  const [confirm, setConfirm] = useState<string>()
  const [busy, setBusy] = useState(false)
  if (!sets.length) return null
  const code = sets[0]!.kind === 'code'
  const when = new Intl.DateTimeFormat(t('language') === 'en' ? 'en' : 'zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  return <div className={css.groups} role="group" aria-label={t(code ? 'groupsCode' : 'groupsNotes')}>
    <strong>{t(code ? 'groupsCode' : 'groupsNotes')}</strong>
    {sets.map(set => {
      const pages = pagesLabel(t, set), n = count(set), on = set.topicId === shown
      const writing = set.state === 'writing'
      return <div key={set.topicId} className={css.group} data-shown={on}>
        <div className={css.groupText}>
          <span>{pages}</span>
          <small>{writing ? t('running', { done: set.done.length, total: set.selectedPages?.length ?? set.pages[1] - set.pages[0] + 1 })
            : code ? t('codeSummary', { n }) : t('groupNotes', { n })} · {when.format(set.createdAt)}{on ? ` · ${t('groupShowing')}` : ''}</small>
        </div>
        {confirm !== set.topicId && <span className={css.groupActions}>
          <Button size="sm" aria-label={`${t(on ? 'groupHide' : 'groupShow')} ${pages}`} onClick={() => view(on ? null : set.topicId)}>{t(on ? 'groupHide' : 'groupShow')}</Button>
          {!writing && <Button size="sm" aria-label={`${t('remove')} ${pages}`} onClick={() => setConfirm(set.topicId)}>{t('remove')}</Button>}
        </span>}
        {confirm === set.topicId && <div className={css.groupConfirm}>
          <p>{t(code ? n ? 'groupDeleteCode' : 'groupDeleteCodeEmpty' : n ? 'groupDeleteNotes' : 'groupDeleteNotesEmpty', { n, pages })}</p>
          <div className={css.panelActions}>
            <span />
            <Button size="sm" onClick={() => setConfirm(undefined)}>{t('cancel')}</Button>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => {
              setBusy(true)
              void remove(set.topicId).finally(() => { setBusy(false); setConfirm(undefined) })
            }}>{t('remove')}</Button>
          </div>
        </div>}
      </div>
    })}
  </div>
}
