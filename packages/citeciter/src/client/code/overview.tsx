import type { CodeEffect } from '@citeciter/lecture-engine'
import type { CodeEditorProps } from './contract.ts'
import { Explanation } from './card.tsx'
import { basename, PartLocation } from './parts.tsx'
import css from './editor.module.css'

/** The overview is a document in its own right, not an arbitrary first file with a caption. */
export function Overview({ player, title, follow, seek, browse, explore }: {
  player: CodeEditorProps
  title: string
  follow: boolean
  seek(index: number): void
  browse(): void
  explore?: ((effect: CodeEffect) => void) | undefined
}) {
  const { material, outline, t } = player
  const { before, after } = outline.overview ?? {}
  return <section className={css.overview} data-code-overview="">
    <div className={css.page} onScroll={() => { if (follow) browse() }}>
      <div className={css.walkthrough}>
        <h1>{title}</h1>
        {!explore && (before || after) && <div className={css.compare}>
          {before && <div><h2>{t('before')}</h2>{before}</div>}
          {after && <div><h2>{t('after')}</h2>{after}</div>}
        </div>}
        {explore ? <nav aria-label={t('effects')}>
          {outline.effects.map((effect, i) => <button type="button" key={i} onClick={() => { explore(effect) }}>
            <span data-verdict={effect.verdict}>{t(effect.verdict)}</span>
            <span>{effect.text}</span>
            <span title={effect.path}>{basename(effect.path)}:{effect.line}</span>
          </button>)}
        </nav> : <nav aria-label={t('parts')}>
          {outline.parts.map((part, i) => {
            if (part.kind === 'overview') return null
            const file = part.place && material.files.find(f => f.key === part.place?.file)
            return <button type="button" key={i} disabled={part.state === 'planned'} onClick={() => { seek(i) }}>
              <span>{part.n ?? '→'}</span>
              <span>{part.title}</span>
              <PartLocation t={t} place={part.place} file={file} />
              {part.state !== 'ready' && <small>{t(part.state)}</small>}
            </button>
          })}
        </nav>}
      </div>
    </div>
    {follow && <div className={css.card} data-dock="true"><Explanation player={player} selection={undefined} /></div>}
  </section>
}
