/** The profile editor loads only for first use, an explicit profile request, or Citer settings. */
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { editPoint, POINT_STATES, pointsOf, type ProfilePoint } from '../../shared/profile-points.ts'
import { FOCUS, PROFILE_BYTES, readProfile, SUBJECT_BYTES, type Focus, type ProfileBody, type ProfileEntry } from '../../shared/profile.ts'
import { Button, Segmented, Switch, TextArea, TextInput } from '../ui/controls.tsx'
import type { ProfileProps as SharedProps } from './index.tsx'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { backgroundChange, personalNotes, styleChange } from './preferences.ts'
import css from './profile.module.css'

export { dictionaries } from './locale.ts'

type ProfileProps = Omit<SharedProps, 't'> & { t: TranslateNS<'citeciterProfile' | 'citeciter'> }
export type Props = ProfileProps & { main: ProfileBody; first: boolean; settings: boolean; keep(on: boolean): void }

/** Display a short formula as text with a real subscript, never as editable markup or raw dollar delimiters. */
function answerText(text: string) {
  return text.split(/(\$[^$\r\n]{1,200}\$)/gu).map((part, i) => {
    if (i % 2 === 0) return part
    const formula = part.slice(1, -1)
    const simple = /^([A-Za-z])_\{?([A-Za-z0-9]+)\}?$/u.exec(formula)
    return simple ? <span key={i}>{simple[1]}<sub>{simple[2]}</sub></span> : formula
  })
}

function FirstUse({ profile, main, t, keep }: Props) {
  const [background, change] = useState('')
  const [status, setStatus] = useState<'idle' | 'busy' | 'error'>('idle')
  const busy = status === 'busy'
  const current = readProfile(main.text).focus
  const save = async (focus?: Focus, saveText = false) => {
    if (busy) return
    setStatus('busy')
    try {
      if (saveText) await profile.save({ ...main, text: backgroundChange(main, background, current ?? 'balanced') })
      else await profile.save(styleChange(main, focus ?? current ?? 'balanced'))
      if (!focus || saveText) keep(false)
      setStatus('idle')
    } catch (_saveFailed) { setStatus('error') }
  }
  return <section className={`${css.inline} ${css.first}`} data-citer-profile="first">
    <div className={css.heading}>
      <h3>{t('profile.first')}</h3>
      <Button size="sm" disabled={busy} onClick={() => { void save() }}>{t('profile.skip')}</Button>
    </div>
    <div className={css.choices}>
      {FOCUS.map(value => <button type="button" disabled={busy} key={value} data-focus={value} aria-pressed={current === value} onClick={() => { void save(value) }}>
        <strong>{t(`profile.${value}`)}</strong>
        <span className={css.hint}>{t(`profile.${value}Hint`)}</span>
      </button>)}
    </div>
    <p className={css.hint}>{t('settings.changeStyle')}</p>
    <details className={css.extra}>
      <summary>{t('profile.background')}</summary>
      <TextInput value={background} onChange={e => { change(e.target.value); keep(!!e.target.value) }} maxLength={160} disabled={busy}
        aria-label={t('profile.background')} placeholder={t('profile.example')} />
      <p className={css.hint}>{t('profile.privacy')}</p>
      <Button size="sm" variant="primary" disabled={busy || !background.trim()} onClick={() => { void save(undefined, true) }}>{t('profile.save')}</Button>
    </details>
    {status === 'error' && <p className={css.error} role="alert">{t('profile.error')}</p>}
  </section>
}

export default function Editor(props: Props) {
  if (props.teaching) return <Teaching {...props} />
  return props.first ? <FirstUse {...props} /> : <ProfileEditor {...props} />
}

function Teaching(props: Props) {
  const [revision, saved] = useState<string>()
  return <section className={css.settings} data-citer-profile="teaching">
    <div className={css.body}>
      <Preferences {...props} saved={revision === props.main.revision} changed={file => saved(file.revision)} />
    </div>
  </section>
}

function ProfileUpdates({ profile, t }: ProfileProps) {
  const on = useSyncExternalStore(profile.updates.subscribe, profile.updates.getSnapshot)
  const memory = useSyncExternalStore(profile.memory.subscribe, profile.memory.getSnapshot)
  const [available, found] = useState<boolean | 'error'>()
  const [offer, suggest] = useState(false)
  const [error, failed] = useState(false)
  useEffect(() => {
    let active = true
    void profile.memoryAvailable().then(ok => {
      if (!active) return
      found(ok)
      if (ok && !profile.memory.getSnapshot()) {
        try {
          const key = 'citeciter:memory-offered'
          if (!window.localStorage.getItem(key)) { window.localStorage.setItem(key, '1'); suggest(true) }
        } catch (_storageBlocked) { /* The switch and disclosure are always present. */ }
      }
    }, () => { if (active) found('error') })
    return () => { active = false }
  }, [profile])
  return <>
    <div className={css.heading}>
      <span>{t('settings.profileUpdates')}</span>
      <Switch checked={on} label={t('settings.profileUpdates')} onChange={value => {
        void profile.setUpdates(value).then(ok => failed(!ok), () => failed(true))
      }} />
    </div>
    <p className={css.hint}>{t('settings.profileUpdatesHint')}</p>
    <div className={css.heading}>
      <span>{t('profile.memory')}</span>
      {/* It costs tokens, so it can always be turned off, even where nothing can be read. */}
      <Switch disabled={available !== true && !memory} checked={memory} label={t('profile.memory')} onChange={value => {
        suggest(false)
        void profile.setMemory(value).then(ok => failed(!ok), () => failed(true))
      }} />
    </div>
    {available === false ? <p className={css.hint}>{t('profile.noMemory')}</p>
      : available === 'error' ? <p className={css.error} role="alert">{t('profile.memoryError')}</p>
      : <p className={css.hint}>{offer && t('profile.memoryFound')}{t('profile.memoryHint')}</p>}
    {error && <p className={css.error} role="alert">{t('profile.error')}</p>}
  </>
}

function Tidy({ profile, t }: ProfileProps) {
  const [status, set] = useState<'idle' | 'busy' | 'draft' | 'error'>('idle')
  const tidy = async () => {
    set('busy')
    try {
      if (!await profile.tidy(t('profile.tidy'), t('profile.tidyPrompt'))) { set('error'); return }
      set('draft')
      profile.close()
    } catch (_draftUnavailable) { set('error') }
  }
  return <div className={css.heading}>
    <Button size="sm" disabled={status === 'busy'} onClick={() => { void tidy() }}>{t('profile.tidy')}</Button>
    {status === 'error' ? <span role="alert" className={css.error}>{t('profile.tidyError')}</span>
      : <span role="status" className={css.hint}>{t(status === 'draft' ? 'profile.tidyReady' : 'profile.tidyHint')}</span>}
  </div>
}

function ProfileEditor(props: Props) {
  const { t, profile, main, settings } = props
  const [file, setFile] = useState<ProfileBody>()
  const [rows, setRows] = useState<ProfileEntry[]>([])
  const [failure, setFailure] = useState(false)
  const [subject, select] = useState<ProfileEntry>()
  const [update, refresh] = useState(0)
  const [saved, setSaved] = useState<string>()
  useEffect(() => {
    let active = true
    void profile.list().then(files => { if (active) setRows(files) }, () => { if (active) setFailure(true) })
    return () => { active = false }
  }, [profile, update])
  useEffect(() => {
    if (!subject) return
    let active = true
    setFailure(false)
    void profile.read(subject.name).then(row => { if (active) setFile(row) }, () => { if (active) setFailure(true) })
    return () => { active = false }
  }, [profile, subject])
  const back = () => { select(undefined); setFile(undefined); setFailure(false) }
  const changed = (next: ProfileBody) => {
    if (!next.revision) back()
    else if (next.name !== 'profile') setFile(next)
    setSaved(next.revision || undefined)
    refresh(n => n + 1)
  }
  return (
    <section className={settings ? css.settings : css.inline} data-citer-profile="editor">
      <div className={css.heading}>
        {subject ? <Button size="sm" onClick={back}>‹ {t('profile.back')}</Button> : <h3>{t('profile.title')}</h3>}
        {!settings && <Button size="sm" onClick={profile.close}>{t('profile.close')}</Button>}
      </div>
      <div className={css.body}>
        {failure && <p className={css.error} role="alert">{t('profile.loadError')}</p>}
        {subject ? <>
          <strong className={css.title}>{subject.kind === 'answers' ? answerText(subject.title) : subject.title}</strong>
          {subject.kind === 'answers' && <p className={css.hint}>{t('profile.answerHint')}</p>}
          {file && <Points key={file.name} profile={profile} t={t} file={file} changed={changed} />}
        </> : <>
          <p className={css.hint}>{t('profile.about')}</p>
          {!settings && <Preferences {...props} saved={saved === main.revision} changed={changed} />}
          <ProfileUpdates profile={profile} t={t} />
          {(main.revision || rows.length > 0) && <Tidy profile={profile} t={t} />}
          {personalNotes(main.text).points && <>
            <strong className={css.title}>{t('profile.me')}</strong>
            <Points key={main.name} profile={profile} t={t} file={main} changed={changed} />
          </>}
          {(['subject', 'answers'] as const).map(kind => {
            const entries = rows.filter(row => row.kind === kind)
            return entries.length > 0 && <div className={css.group} key={kind}>
              <strong className={css.title}>{t(kind === 'answers' ? 'profile.answers' : 'profile.notes')}</strong>
              {entries.map(row => <button type="button" data-citer-subject="" className={css.subject} key={row.id} onClick={() => select(row)}>
                <span>{kind === 'answers' ? answerText(row.title) : row.title}</span>
                <span className={css.hint}>{kind === 'answers'
                  ? row.count === 1 ? t('settings.answersOne') : t('settings.answersCount', { count: row.count })
                  : row.count === 1 ? t('profile.single') : t('profile.count', { count: row.count })} · {new Date(row.updatedAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}</span>
                <span aria-hidden="true">›</span>
              </button>)}
            </div>
          })}
          {settings && <Vault profile={profile} t={t} />}
          {settings && props.notes}
        </>}
      </div>
    </section>
  )
}

function Preferences({ profile, t, main: file, changed, saved, teaching }: Props & { saved: boolean; changed(file: ProfileBody): void }) {
  const initial = readProfile(file.text)
  const focus = initial.focus ?? 'balanced'
  const [draft, change] = useState<string>()
  const { prose } = personalNotes(file.text)
  const content = draft ?? prose
  const [confirm, ask] = useState(false)
  const [status, setStatus] = useState<'idle' | 'busy' | 'error'>('idle')
  const body = backgroundChange(file, content, focus)
  const count = new TextEncoder().encode(body).length
  const busy = status === 'busy'
  const unchanged = content === prose
  const edit = (text: string) => { change(text); ask(false) }
  const save = async (text: string | null, styleOnly = false) => {
    if (busy) return
    setStatus('busy')
    try {
      changed(await profile.save({ name: file.name, revision: file.revision, text }))
      if (!styleOnly) change(undefined)
      setStatus('idle')
      ask(false)
    } catch (_saveFailed) { setStatus('error') }
  }
  return <>
    <div className={css.heading}>
    <strong className={css.title}>{t('profile.focus')}</strong>
    <Segmented<Focus> label={t('profile.focus')} disabled={busy} value={focus}
      options={FOCUS.map(value => ({ value, label: t(`profile.${value}`) }))}
      onChange={value => { if (value !== focus) void save(styleChange(file, value).text, true) }} />
    </div>
    <p className={css.hint}>{t(`profile.${focus}Hint`)}</p>
    {teaching}
    <strong className={css.title}>{t('profile.background')}</strong>
    <TextArea value={content} disabled={busy} aria-label={t('profile.background')} placeholder={t('profile.example')} rows={2} onChange={e => edit(e.target.value)} />
    <p className={css.hint}>{t('profile.privacy')}</p>
    {count > PROFILE_BYTES * 0.85 && <p className={count > PROFILE_BYTES ? css.error : css.hint}>{t('profile.nearLimit', { used: count, limit: PROFILE_BYTES })}</p>}
    {status === 'error' && <p role="alert" className={css.error}>{t('profile.error')}</p>}
    {file.revision && <p className={css.hint}>{t('profile.retained')}</p>}
    <div className={css.actions}>
      {file.revision && <Button size="sm" disabled={busy} variant={confirm ? 'danger' : 'ghost'} onClick={() => {
        if (confirm) void save(null)
        else ask(true)
      }}>{t(confirm ? 'profile.confirm' : 'profile.reset')}</Button>}
      {confirm ? <Button size="sm" disabled={busy} onClick={() => ask(false)}>{t('profile.cancel')}</Button>
        : <Button size="sm" variant="primary" disabled={busy || count > PROFILE_BYTES || unchanged} onClick={() => { void save(body) }}>
          {t(unchanged && saved ? 'profile.saved' : 'profile.save')}
        </Button>}
    </div>
  </>
}

function Points({ profile, t, file, changed }: ProfileProps & { file: ProfileBody; changed(file: ProfileBody): void }) {
  const [editing, edit] = useState<ProfilePoint & { revision: string }>()
  const [removal, confirm] = useState<{ id: string; revision: string }>()
  const remove = removal?.id
  const pending = editing ?? removal
  const stale = !!pending && pending.revision !== file.revision
  const [status, setStatus] = useState<'idle' | 'busy' | 'error'>('idle')
  const [query, search] = useState('')
  const filter = useRef<HTMLInputElement>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const focusAfter = useRef<string[]>([])
  const personal = file.name === 'profile'
  const all = pointsOf(file.text).filter(point => !personal || point.state !== 'answers')
  const term = query.trim().toLocaleLowerCase()
  const points = term ? all.filter(p => `${p.text} ${t(`profile.${p.state}`)}`.toLocaleLowerCase().includes(term)) : all
  const groups = (['unsure', 'knows', 'prefers', 'answers'] as const).map(state => ({ state, group: points.filter(p => p.state === state) }))
  const details = (point: ProfilePoint) => {
    const date = point.date && new Date(`${point.date}T12:00:00`)
    const stamp = date && Number.isFinite(date.getTime()) && date.toLocaleDateString(t('profile.locale'), {
      month: 'short', day: 'numeric', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
    })
    return [point.basis && t(`profile.${point.basis}`), stamp].filter(Boolean).join(' · ')
  }
  const busy = status === 'busy'
  const bytes = new TextEncoder().encode(file.text).length
  useLayoutEffect(() => {
    if (busy || !focusAfter.current.length) return
    const target = focusAfter.current.map(id => buttons.current.get(id)).find(Boolean) ?? filter.current
    focusAfter.current = []
    target?.focus({ preventScroll: true })
  }, [busy, pending])
  const save = async (text: string | null) => {
    if (!pending || stale || busy) return
    setStatus('busy')
    try {
      const next = await profile.save({ ...file, text })
      // Use the displayed order, not the file order. A changed state or text can also hide the edited row.
      const order = groups.flatMap(({ group }) => group.map(p => p.id))
      const at = order.indexOf(pending.id)
      if (at >= 0) focusAfter.current = [pending.id, order[at + 1], order[at - 1]].filter(id => id !== undefined)
      changed(next)
      setStatus('idle'); edit(undefined); confirm(undefined)
    } catch (_saveFailed) { setStatus('error') }
  }
  const deletion = (point?: ProfilePoint) => {
    const key = point?.id ?? 'all'
    if (key !== remove) return <Button size="sm" disabled={busy} onClick={() => { edit(undefined); confirm({ id: key, revision: file.revision }) }}>
      {t(!point && !file.name.startsWith('answers-') ? 'profile.removeSubject' : 'profile.delete')}
    </Button>
    return <>
      <Button size="sm" disabled={busy} onClick={() => confirm(undefined)}>{t('profile.cancel')}</Button>
      <Button size="sm" disabled={busy || stale} variant="danger" onClick={() => {
        void save(point && (point.state !== 'answers' || all.length > 1) ? editPoint(file.text, point, null) : null)
      }}>{t('profile.confirm')}</Button>
    </>
  }
  return <>
    {(all.length > 20 || query) && <TextInput ref={filter} type="search" value={query} placeholder={t('profile.filter')} aria-label={t('profile.filter')}
      onChange={e => { search(e.target.value); confirm(undefined) }} disabled={busy || !!editing && !stale} />}
    {!points.length && <p className={css.hint}>{t(term ? 'profile.noMatch' : 'profile.empty')}</p>}
    {groups.map(({ state, group }) => {
      return group.length > 0 && <div className={css.group} key={state}>
        <strong className={css.groupTitle}>{t(`profile.${state}`)} · {group.length}</strong>
        {group.map(point => <div className={css.point} key={point.id}>
          {editing?.id === point.id ? <>
            {editing.state !== 'answers' && <Segmented label={t('profile.notes')} value={editing.state} disabled={busy}
              options={POINT_STATES.map(value => ({ value, label: t(`profile.${value}`) }))} onChange={value => edit({ ...editing, state: value })} />}
            <TextArea autoFocus rows={2} aria-label={t('profile.edit')} disabled={busy} value={editing.text} onChange={e => edit({ ...editing, text: e.target.value })} />
            <div className={css.actions}>
              <Button size="sm" disabled={busy} onClick={() => edit(undefined)}>{t('profile.cancel')}</Button>
              <Button size="sm" variant="primary" disabled={busy || stale || !editing.text.trim()} onClick={() => { void save(editPoint(file.text, point, editing)) }}>{t('profile.save')}</Button>
            </div>
          </> : <>
            <div className={css.pointRow}>
              <div className={css.fact}>
                <span>{point.state === 'answers' ? answerText(point.text) : point.text}</span>
                {(point.date || point.basis) && <span className={css.hint}>{details(point)}</span>}
              </div>
              <div className={css.actions}>
                {remove !== point.id && <Button size="sm" disabled={busy}
                  ref={node => { if (node) buttons.current.set(point.id, node); else buttons.current.delete(point.id) }}
                  onClick={() => { confirm(undefined); edit({ ...point, revision: file.revision }) }}>{t('profile.edit')}</Button>}
                {deletion(point)}
              </div>
            </div>
          </>}
        </div>)}
      </div>
    })}
    {bytes > SUBJECT_BYTES * 0.85 && <p className={css.hint}>{t('profile.nearLimit', { used: bytes, limit: SUBJECT_BYTES })}</p>}
    {(status === 'error' || stale && !busy) && <p role="alert" className={css.error}>{t('profile.error')}</p>}
    <p className={css.hint}>{t('profile.retained')}</p>
    {!personal && <div className={css.actions}>{deletion()}</div>}
  </>
}

function Vault({ profile, t }: ProfileProps) {
  const id = useId()
  const [choices, setChoices] = useState<string[]>([])
  const [folder, setFolder] = useState('')
  const [original, setOriginal] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    void profile.vaults().then(next => {
      if (!active) return
      setChoices(next.choices); setOriginal(next.folder); setFolder(next.folder)
    }, () => { if (active) setError(true) })
    return () => { active = false }
  }, [profile])
  const edit = (text: string) => { setFolder(text); setError(false) }
  const save = async (path: string) => {
    if (path && !/^(?:\/|[a-z]:[\\/]|\\\\)/iu.test(path)) { setError(true); return }
    setBusy(true)
    try {
      if (await profile.connect(path)) { edit(path); setOriginal(path) }
      else setError(true)
    } catch (_writeFailed) { setError(true) } finally { setBusy(false) }
  }
  return <div className={css.vault}>
    <label htmlFor={id}>{t('profile.vault')}</label>
    <p className={css.hint}>{t('profile.vaultHint')}</p>
    {choices.length > 0 && <select className={css.select} aria-label={t('profile.detected')} value=""
      disabled={busy} onChange={e => edit(e.target.value)}>
      <option value="" disabled>{t('profile.detected')}</option>
      {choices.map(path => <option value={path} key={path}>{path}</option>)}
    </select>}
    <TextInput id={id} value={folder} placeholder={t('profile.path')} maxLength={1024} disabled={busy || original === undefined} onChange={e => edit(e.target.value)} />
    {error && <p className={css.error} role="alert">{t('profile.vaultError')}</p>}
    <div className={css.actions}>
      {original && <Button size="sm" disabled={busy} onClick={() => { void save('') }}>{t('profile.disconnect')}</Button>}
      <Button size="sm" variant="primary" disabled={busy || original === undefined || original === folder.trim()} onClick={() => { void save(folder.trim()) }}>{t('profile.save')}</Button>
    </div>
  </div>
}
