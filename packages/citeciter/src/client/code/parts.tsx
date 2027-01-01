import { useLayoutEffect, useRef } from 'react'
import type { CodeEffect, CodePartRow } from '@citeciter/lecture-engine'
import type { CodeFile } from '../../shared/code.ts'
import type { CodeSurfaceProps } from './contract.ts'
import { lineLabel } from './location.ts'
import css from './parts.module.css'

export function basename(path: string) {
  return path.split(/[\\/]/u).at(-1)
}

export function Counts({ added, deleted }: { added: number; deleted: number }) {
  return <span className={css.counts}><span>+{added}</span> <span>−{deleted}</span></span>
}

/** A part can start in removed code. Its location describes the snapshot, not a jump into today's file. */
export function PartLocation({ t, place, file, className }: {
  t: CodeSurfaceProps['t']
  place: CodePartRow['place']
  file: CodeFile | undefined
  className?: string | undefined
}) {
  if (!place || !file) return null
  const old = place.side === 'old' || file.status === 'deleted'
  const path = old ? file.from ?? file.path : file.path
  return <span className={className} title={path}>{basename(path)}:{lineLabel(t, old, place.line, place.to)}</span>
}

/** The same outline in the board sidebar and the editor explorer. Planned entries have no beat to seek to yet. */
export function Outline({ outline, moment, material, actions, t, explore }: CodeSurfaceProps & { explore?(effect: CodeEffect): void }) {
  const current = moment?.part
  const active = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => { active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [current])
  const effectsPart = outline.parts.findIndex(part => part.kind === 'effect' && part.state !== 'planned')
  const files = new Map(material.files.map(file => [file.key, file]))
  return <nav aria-label={t('parts')} className={css.list} data-editor={explore ? '' : undefined}>
    {explore && <div className={css.section}>{t('parts')}</div>}
    {outline.parts.map((part, i) => {
      const done = current !== undefined && current > i && part.state === 'ready'
      return <button key={i} type="button" className={css.item} ref={i === current ? active : undefined}
        aria-current={i === current ? 'step' : undefined} disabled={part.state === 'planned'} onClick={() => { actions.seekPart(i) }}>
        <span className={css.marker} data-done={done || undefined} aria-hidden="true">{done ? '✓' : part.n ?? (part.kind === 'overview' ? '◎' : '→')}</span>
        <span className={css.label}>{part.title}
          <PartLocation t={t} className={css.path} place={part.place} file={part.place && files.get(part.place.file)} />
        </span>
        {part.state !== 'ready' && <span className={css.tag}>{t(part.state)}</span>}
      </button>
    })}
    {!!outline.effects.length && effectsPart < 0 && <div className={css.section}>{t('effects')}</div>}
    {outline.effects.map((effect, i) => {
      const check = effect.verdict === 'check'
      return <button key={i} type="button" className={css.item} title={effect.name ?? effect.path}
        disabled={!explore && !actions.openFile && effectsPart < 0} onClick={() => {
          if (explore) explore(effect)
          else if (actions.openFile) actions.openFile(effect.path, effect.line)
          else if (effectsPart >= 0) actions.seekPart(effectsPart)
        }}>
        <span className={css.marker} data-check={check || undefined} aria-label={t(effect.verdict)}>{check ? '!' : '–'}</span>
        <span className={css.label}>{effect.text}<span className={css.path} title={effect.path}>{basename(effect.path)}:{effect.line}</span></span>
        {check && <span className={css.tag} data-check="">{t('check')}</span>}
      </button>
    })}
  </nav>
}

/** Beside the board on wide screens, below it when space is tight. The board page owns that split. */
export default function Parts(props: CodeSurfaceProps) {
  const { actions, material, t } = props
  return <aside className={css.parts} data-code-parts="">
    <div className={css.scroll}>
      <div className={css.summary}><strong>{t('changes')}</strong>
        {material.total === 1 ? t('oneFile') : t('files', { count: material.total })} · <Counts {...material} />
      </div>
      <Outline {...props} />
    </div>
    {actions.sendBack && <button type="button" className={css.back} onClick={actions.sendBack}>{t('sendBack')}</button>}
  </aside>
}
