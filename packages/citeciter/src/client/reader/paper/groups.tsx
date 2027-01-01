/**
 * Every set of one kind, newest first, in the 看重点 and 对照代码 panels. Each row says whether its marks show, are
 * covered by newer runs or are put away, names the conversation it came from, and shows, hides, shows alone or deletes
 * only itself. The delete confirmation names the pages, the count and what else goes, because a shared 删除 once removed
 * the wrong set.
 */
import { useState } from 'react'
import { Button } from '../../ui/buttons.tsx'
import type { PaperSet } from '../../../shared/paper.ts'
import type { ReaderT } from '../locale.ts'
import { runState, type Choice, type Visible } from './visible.ts'
import { deleteWords, pagesLabel } from './words.ts'
import css from './paper.module.css'

const count = (set: PaperSet) => set.kind === 'code' ? set.pairs.length : set.notes.length
const STATE = { shown: 'groupShowing', covered: 'groupCovered', hidden: 'groupHidden' } as const

export interface GroupsProps {
  t: ReaderT
  /** Sets of one kind, newest first. */
  sets: readonly PaperSet[]
  choice: Choice
  view: Visible
  toggle(id: string, show: boolean): void
  /** Shows one run alone, or with `undefined` every run. */
  solo(id: string | undefined): void
  remove(id: string): Promise<void>
  /** Opens the set's Topic in its own conversation, where the model's reading and any questions about it live. */
  open(set: PaperSet): void
}

export function Groups({ t, sets, choice, view, toggle, solo, remove, open }: GroupsProps) {
  const [confirm, setConfirm] = useState<string>()
  const [busy, setBusy] = useState(false)
  /** The run whose delete failed; its confirmation stays open and says so. */
  const [failed, setFailed] = useState<string>()
  if (!sets.length) return null
  const code = sets[0]!.kind === 'code'
  const when = new Intl.DateTimeFormat(t('language') === 'en' ? 'en' : 'zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  return <div className={css.groups} role="group" aria-label={t(code ? 'groupsCode' : 'groupsNotes')}>
    <strong>{t(code ? 'groupsCode' : 'groupsNotes')}</strong>
    {sets.map(set => {
      const pages = pagesLabel(t, set), n = count(set), state = runState(set, choice, view), on = state !== 'hidden'
      const alone = choice.solo === set.id && !choice.off
      const writing = set.state === 'writing'
      return <div key={set.id} className={css.group} data-shown={on}>
        <div className={css.groupText}>
          <span>{pages}</span>
          <small>{writing ? t('running', { done: set.done.length, total: set.selectedPages?.length ?? set.pages[1] - set.pages[0] + 1 })
            : code ? t('codeSummary', { n }) : t('groupNotes', { n })} · {when.format(set.createdAt)} · {t(alone ? 'groupAlone' : STATE[state])}</small>
          {set.origin && <small className={css.groupFrom}>{t('groupFrom', { title: set.origin.title || t('untitledTopic') })}</small>}
        </div>
        {confirm !== set.id && <span className={css.groupActions}>
          <Button size="sm" aria-label={`${t(on ? 'groupHide' : 'groupShow')} ${pages}`} onClick={() => toggle(set.id, !on)}>{t(on ? 'groupHide' : 'groupShow')}</Button>
          {sets.length > 1 && <Button size="sm" aria-label={`${t(alone ? 'groupAll' : 'groupSolo')} ${pages}`} onClick={() => solo(alone ? undefined : set.id)}>{t(alone ? 'groupAll' : 'groupSolo')}</Button>}
          <Button size="sm" aria-label={`${t('openTopic')} ${pages}`} onClick={() => open(set)}>{t('groupTopic')}</Button>
          {!writing && <Button size="sm" aria-label={`${t('remove')} ${pages}`} onClick={() => setConfirm(set.id)}>{t('remove')}</Button>}
        </span>}
        {confirm === set.id && <div className={css.groupConfirm}>
          <p>{t(deleteWords(set), { n, pages })}</p>
          {failed === set.id && <p role="alert">{t('groupRemoveFailed')}</p>}
          <div className={css.panelActions}>
            <span />
            <Button size="sm" onClick={() => { setConfirm(undefined); setFailed(undefined) }}>{t('cancel')}</Button>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => {
              setBusy(true)
              setFailed(undefined)
              void remove(set.id).then(() => { setBusy(false); setConfirm(undefined) },
                (_refused: unknown) => { setBusy(false); setFailed(set.id) })
            }}>{t('remove')}</Button>
          </div>
        </div>}
      </div>
    })}
  </div>
}
