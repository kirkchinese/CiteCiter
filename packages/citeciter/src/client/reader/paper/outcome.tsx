/**
 * Why a finished run shows nothing, or why it stopped early, in the reading area rather than in header small print:
 * the user spent tokens on it and needs the reason and one next step.
 */
import { useState } from 'react'
import { Button } from '../../ui/buttons.tsx'
import type { PaperSet } from '../../../shared/paper.ts'
import type { ReaderT } from '../locale.ts'
import { explain } from './words.ts'
import css from './paper.module.css'

export interface OutcomeProps {
  t: ReaderT
  set: PaperSet
  /** Card width beside the page; absent on narrow readers, where the card sits at the bottom. */
  width?: number | undefined
  /** Opens the start panel of the set's kind. */
  again(): void
}

export function Outcome({ t, set, width, again }: OutcomeProps) {
  // Over a page with marks the card can be put away; it comes back with the next set.
  const [closed, setClosed] = useState<string>()
  const said = explain(t, set)
  if (!said || closed === set.topicId) return null
  return <div className={css.empty} data-compact={width === undefined} style={width === undefined ? undefined : { width }} role="status" data-citer-outcome="">
    {said.text.map(line => <p key={line}>{line}</p>)}
    {said.searched && said.searched.length > 0 && <details className={css.searched}>
      <summary>{t('outcome_searched', { n: said.searched.length })}</summary>
      <ul>{said.searched.map(file => <li key={file}>{file}</li>)}</ul>
    </details>}
    <div className={css.panelActions}>
      <Button size="sm" variant="primary" onClick={again}>{t(said.next)}</Button>
      <Button size="sm" onClick={() => setClosed(set.topicId)}>{t('close')}</Button>
    </div>
  </div>
}
