import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CodeEffect } from '@citeciter/lecture-engine'
import { pathView, type CodeFile, type CodeFileBody } from '../../shared/code.ts'
import type { CodeEditorProps } from './contract.ts'
import { basename, Counts, Outline } from './parts.tsx'
import { Explanation, LineActions } from './card.tsx'
import { useSize } from './size.ts'
import { Viewport, type ViewProps, type Visit } from './viewport.tsx'
import { Overview } from './overview.tsx'
import { lineLabel } from './location.ts'
import css from './editor.module.css'

const LETTER = { added: 'A', modified: 'M', deleted: 'D', renamed: 'R', unchanged: '' }
const LANGUAGES: Record<string, string> = {
  typescript: 'TypeScript', tsx: 'TSX', javascript: 'JavaScript', jsx: 'JSX', json: 'JSON', python: 'Python', java: 'Java',
  c: 'C', cpp: 'C++', csharp: 'C#', go: 'Go', rust: 'Rust', kotlin: 'Kotlin', swift: 'Swift', php: 'PHP', ruby: 'Ruby',
  shellscript: 'Shell Script', powershell: 'PowerShell', sql: 'SQL', html: 'HTML', css: 'CSS', scss: 'SCSS', vue: 'Vue',
  svelte: 'Svelte', yaml: 'YAML', toml: 'TOML', xml: 'XML', markdown: 'Markdown', lua: 'Lua', dart: 'Dart', r: 'R',
  matlab: 'MATLAB', latex: 'LaTeX', dockerfile: 'Dockerfile',
}

function language({ lang }: CodeFile) {
  return Object.hasOwn(LANGUAGES, lang) ? LANGUAGES[lang] : 'Plain Text'
}

function FileName({ file }: { file: CodeFile }) {
  const extension = basename(file.path)?.split('.').at(-1) ?? file.lang
  return <><span className={css.icon} data-lang={file.lang} aria-hidden="true">{extension.slice(0, 3).toUpperCase()}</span>
    <span className={css.name}><bdi>{basename(file.path)}</bdi></span></>
}

function FileView(props: Omit<ViewProps, 'lines'>) {
  const { player, file, visit } = props
  const { t, file: load } = player
  const [body, setBody] = useState<CodeFileBody | 'failed'>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (file.body === 'none') return
    let active = true
    void load(file.key).then(value => { if (active) setBody(value) }, () => { if (active) setBody('failed') })
    return () => { active = false }
  }, [load, file.key, file.body, attempt])
  if (body && body !== 'failed' && body.rows.length) return <Viewport {...props} lines={body.rows} />
  return <div className={css.unavailable}>
    <div role="status">{file.body === 'none' ? t(file.omitted ?? 'unavailable') : body === 'failed' ? t('failed') : body ? t('empty') : t('loading')}
      {body === 'failed' && <button type="button" onClick={() => { setBody(undefined); setAttempt(n => n + 1) }}>{t('retry')}</button>}
    </div>
    {!visit && player.moment && (body || file.body === 'none') && <div className={css.card} data-dock="true"><Explanation player={player} selection={undefined} /></div>}
  </div>
}

/** A manual visit leaves the timeline untouched. The transport and the return chip both rejoin the current beat. */
export default function Editor(player: CodeEditorProps) {
  const { t, outline, material, moment, actions, playing } = player
  const { ref, width } = useSize<HTMLDivElement>()
  const [visit, setVisit] = useState<Visit | null>(null)
  const [stepped, setStepped] = useState(false)
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const explorer = useRef<HTMLElement>(null)
  const activeTab = useRef<HTMLButtonElement>(null)
  const next = useRef<(() => void) | null>(null)
  const narrow = width < 720
  const compact = width < 1100
  const part = moment && outline.parts[moment.part]
  const intro = outline.parts.find(p => p.kind === 'overview')
  const effects = part?.kind === 'effect' && !moment?.shot && (!visit || visit.key === 'effects')
  const overview = effects || (!!intro && (visit ? visit.key === 'overview' : part?.kind === 'overview' || !part))
  const key = visit?.key ?? moment?.shot?.file ?? part?.place?.file
  const file = material.files.find(f => f.key === key) ?? material.files.find(f => f.body !== 'none') ?? material.files[0]
  // The range of a shot counts lines of the new file; next to the old version it would name the wrong ones.
  const target = moment?.shot?.look ?? (moment?.shot?.state === 'old' ? undefined : moment?.shot)
  const line = visit ? visit.line : target?.from
  const old = (visit ? visit.side : target?.side) === 'old' || file?.status === 'deleted'
  const label = line !== undefined && lineLabel(t, old, line, visit ? undefined : target?.to)
  const changed = material.files.filter(f => f.status !== 'unchanged')
  // One shared outside folder is named by its last segment; otherwise outside paths stay whole, with `~` for the home folder.
  const view = pathView(changed.map(f => f.path), material.home)
  const shared = view.base?.split('/').at(-1)
  const place = (path: string) => shared && view.short(path) !== path ? `${shared}/${view.short(path)}` : pathView([], material.home).short(path)
  const related = material.files.filter(f => f.status === 'unchanged' && !outline.effects.some(effect => effect.file === f.key))
  const tabs = changed.slice(0, 8)
  if (file && !overview && !tabs.includes(file)) tabs.splice(7, 1, file)
  useLayoutEffect(() => { setVisit(null) }, [moment?.beat, material.id])
  useLayoutEffect(() => {
    if (playing) { setVisit(null); setStepped(false) }
  }, [playing])
  useLayoutEffect(() => { activeTab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [file?.key, overview, effects])
  useLayoutEffect(() => {
    explorer.current?.querySelector('[data-files] [aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [file?.key, overview, open, compact])
  useLayoutEffect(() => {
    if (open) explorer.current?.querySelector<HTMLButtonElement>('button[aria-current="step"], button[aria-current="true"]')?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => { if (!compact) setOpen(false) }, [compact])
  const close = () => {
    if (open) trigger.current?.focus({ preventScroll: true })
    setOpen(false)
  }
  const browse = (target: Visit) => {
    if (!visit) player.pause()
    setVisit(target)
    close()
  }
  const seekPart = (index: number) => {
    player.pause()
    actions.seekPart(index)
    setVisit(null)
    setStepped(true)
    close()
  }
  const resume = () => { setVisit(null); setStepped(false); player.resume() }
  const explore = (effect: CodeEffect) => { browse({ key: effect.file, line: effect.line, side: 'new', jump: true }) }
  const fileButton = (f: CodeFile) => <button type="button" className={css.file} key={f.key} title={`${f.path} · ${language(f)}`}
    aria-current={!overview && file?.key === f.key || undefined} onClick={() => { browse({ key: f.key, jump: true }) }}>
    <FileName file={f} /><span data-status={f.status}>{LETTER[f.status]}</span>
  </button>
  return <div className={css.editor} ref={ref} data-code-editor="" data-narrow={narrow || undefined} tabIndex={0}
    aria-label={t('editor')} onKeyDown={event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing) return
      if (event.key === 'Escape' && open) { event.stopPropagation(); close(); return }
      if (event.key === 'F8') { event.preventDefault(); next.current?.(); return }
      const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
      if (!direction) return
      const index = (moment?.part ?? -1) + direction
      const target = outline.parts[index]
      if (target && target.state !== 'planned') { event.preventDefault(); seekPart(index) }
    }}>
    {compact && open && <div className={css.mask} onClick={close} />}
    {(!compact || open) && <aside className={css.explorer} ref={explorer} data-overlay={compact || undefined}>
      <div className={css.heading}>{t('changes')}<Counts {...material} /></div>
      <div className={css.files} data-files="">{changed.map(fileButton)}</div>
      <div className={css.outline}>
        <Outline {...player} actions={{ ...actions, seekPart }} explore={explore} />
        {!!related.length && <div className={css.heading}>{t('related')}</div>}
        {related.map(fileButton)}
      </div>
    </aside>}
    <div className={css.main}>
      <div className={css.tabbar}>
        {compact && <button type="button" ref={trigger} className={css.toggle} aria-expanded={open} aria-label={t('explorer')}
          title={t('explorer')} onClick={() => { setOpen(!open) }}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" /></svg>
          {narrow && <>{t('parts')} ▾</>}
        </button>}
        <div className={css.tabs}>
          {intro && <button type="button" className={css.tab} title={intro.title} ref={overview && !effects ? activeTab : undefined}
            aria-current={overview && !effects || undefined} onClick={() => { browse({ key: 'overview' }) }}>{t('overview')}</button>}
          {effects && <button type="button" className={css.tab} ref={activeTab} aria-current="true"
            onClick={() => { browse({ key: 'effects' }) }}>{t('effects')}</button>}
          {tabs.map(f => {
            const current = !overview && f.key === file?.key
            return <button type="button" key={f.key} className={css.tab} title={`${f.path} · ${language(f)}`} ref={current ? activeTab : undefined}
              aria-current={current || undefined} onClick={() => { browse({ key: f.key, jump: true }) }}>
              <FileName file={f} />{current && !narrow && f.status !== 'unchanged' && <span>{t('diff')}</span>}
            </button>
          })}
        </div>
        {(visit || stepped) && <button type="button" className={css.resume} onClick={resume}>↩ {t('resume')}</button>}
      </div>
      {overview ? <Overview player={player} title={effects ? part.title : intro?.title ?? t('overview')} follow={!visit && !!moment}
        seek={seekPart} explore={effects ? explore : undefined} browse={() => { browse({ key: effects ? 'effects' : 'overview' }) }} />
        : file ? <>
          <div className={css.crumbs}>
            <span title={file.from ? `${file.from} → ${file.path}` : file.path}><bdi>{place(file.path).replace(/[\\/]/gu, ' › ')}</bdi></span>
            {visit?.selection && <LineActions player={player} selection={visit.selection} />}
            {file.body !== 'none' && file.added + file.deleted > 0 && <button type="button" title={t('next')} aria-label={t('next')} onClick={() => { next.current?.() }}>↓</button>}
          </div>
          <FileView key={`${material.id}:${file.key}`} file={file} player={player} narrow={narrow} visit={visit} browse={browse} next={next} />
          <div className={css.status}>
            {part?.n && <span>{t('part', { n: part.n, count: outline.parts.filter(p => p.kind === 'change').length })}</span>}
            {file.body === 'hunks' && <span>{t('hunks')}</span>}
            {label && <span>{old ? label : t('line', { line: label })}</span>}
            <span>{language(file)}</span>
          </div>
        </> : <div role="status">{t('unavailable')}</div>}
    </div>
  </div>
}
