/** The profile view of the page: how to teach me and about me on the left, the points by subject on the right. */
import { useCallback, useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { editPoint, POINT_STATES, type PointState, type ProfilePoint } from '../../../shared/profile-points.ts'
import { readProfile, type Focus, type ProfileBody } from '../../../shared/profile.ts'
import { backgroundChange, personalNotes, styleChange } from '../../profile/preferences.ts'
import type { ProfileClient } from '../../profile/index.tsx'
import { SearchIcon } from '../../topic/icons.tsx'
import { Button, Segmented, Switch, TextArea, TextInput } from '../../ui/controls.tsx'
import { PlusIcon } from '../../ui/icons.tsx'
import type { PageViewProps } from '../contract.ts'
import { cardsOf, counts, narrowed, pointId, withPoint, type Card, type PointFilter, type SubjectFile } from './points.ts'
import css from './profile.module.css'

export { dictionaries } from './locale.ts'
export const namespace = 'citeciterProfileView'

type T = TranslateNS<'citeciterProfileView' | 'citeciter'>
type Props = PageViewProps<'citeciterProfileView'>
/** Save one profile file; resolves the saved body, or undefined after showing why it failed. */
type Save = (file: ProfileBody, text: string | null) => Promise<ProfileBody | undefined>

const FOCUS_ORDER: readonly Focus[] = ['engineering', 'balanced', 'learning']
const FILTERS: readonly PointFilter[] = ['all', 'unsure', 'knows', 'prefers']

function FocusBlock({ t, main, save }: { t: T; main: ProfileBody; save: Save }) {
  const focus = readProfile(main.text).focus ?? 'balanced'
  const [busy, setBusy] = useState(false)
  return <section className={css.block}>
    <h3>{t('pv.focus')}</h3>
    <Segmented<Focus> className={css.wide} label={t('pv.focus')} value={focus} disabled={busy}
      options={FOCUS_ORDER.map(value => ({ value, label: t(`pv.${value}`) }))}
      onChange={value => {
        if (value === focus) return
        setBusy(true)
        void save(main, styleChange(main, value).text).finally(() => { setBusy(false) })
      }} />
    <p>{t(`pv.${focus}Hint`)}</p>
  </section>
}

function About({ t, main, save }: { t: T; main: ProfileBody; save: Save }) {
  const { prose } = personalNotes(main.text)
  const [draft, setDraft] = useState<string>()
  const [busy, setBusy] = useState(false)
  const id = useId()
  const value = draft ?? prose
  const dirty = draft !== undefined && draft !== prose
  const commit = async (): Promise<void> => {
    setBusy(true)
    const saved = await save(main, backgroundChange(main, value, readProfile(main.text).focus ?? 'balanced'))
    setBusy(false)
    if (saved !== undefined) setDraft(undefined)
  }
  return <section className={css.block}>
    <h3><label htmlFor={id}>{t('pv.about')}</label></h3>
    <TextArea id={id} className={css.about} rows={3} value={value} disabled={busy} placeholder={t('pv.aboutPlaceholder')}
      aria-describedby={`${id}-hint`} onChange={event => { setDraft(event.target.value) }} />
    <p id={`${id}-hint`}>{t('pv.aboutHint')}</p>
    {dirty && <div className={css.actions}>
      <Button size="sm" disabled={busy} onClick={() => { setDraft(undefined) }}>{t('pv.cancel')}</Button>
      <Button size="sm" variant="primary" disabled={busy} onClick={() => { void commit() }}>{t('pv.save')}</Button>
    </div>}
  </section>
}

function Who({ t, profile }: { t: T; profile: ProfileClient }) {
  const updates = useSyncExternalStore(profile.updates.subscribe, profile.updates.getSnapshot)
  const [failed, setFailed] = useState(false)
  const id = useId()
  const set = (change: Promise<boolean>): void => { void change.then(ok => { setFailed(!ok) }, (_rejected: unknown) => { setFailed(true) }) }
  return <section className={css.block}>
    <h3>{t('pv.who')}</h3>
    <div className={css.switch}>
      <span id={`${id}-updates`}>{t('pv.updates')}</span>
      <Switch checked={updates} label={t('pv.updates')} describedBy={`${id}-updates-hint`} onChange={value => { set(profile.setUpdates(value)) }} />
    </div>
    <p id={`${id}-updates-hint`}>{t('pv.updatesHint')}</p>
    {failed && <p className={css.error} role="alert">{t('pv.saveError')}</p>}
  </section>
}

function Vault({ t, profile }: { t: T; profile: ProfileClient }) {
  const [state, setState] = useState<{ folder: string; choices: string[] }>()
  const [editing, setEditing] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const id = useId()
  useEffect(() => {
    let active = true
    void profile.vaults().then(next => { if (active) setState(next) }, (_unavailable: unknown) => { if (active) setState({ folder: '', choices: [] }) })
    return () => { active = false }
  }, [profile])
  const connect = async (path: string): Promise<void> => {
    if (path !== '' && !/^(?:\/|[a-z]:[\\/]|\\\\)/iu.test(path)) { setError(true); return }
    setBusy(true)
    try {
      if (await profile.connect(path)) {
        setState(current => ({ folder: path, choices: current?.choices ?? [] }))
        setEditing(undefined)
        setError(false)
      } else setError(true)
    } catch (_refused) { setError(true) } finally { setBusy(false) }
  }
  if (state === undefined) return <section className={css.block}><h3>{t('pv.vault')}</h3></section>
  return <section className={css.block}>
    <h3>{t('pv.vault')}</h3>
    {editing === undefined ? <div className={css.field}>
      <span className={state.folder === '' ? css.faint : css.path}>{state.folder || t('pv.noVault')}</span>
      <Button size="sm" onClick={() => { setEditing(state.folder) }}>{t(state.folder === '' ? 'pv.connect' : 'pv.change')}</Button>
    </div> : <>
      {state.choices.length > 0 && <select className={css.select} aria-label={t('pv.detected')} value="" disabled={busy}
        onChange={event => { setEditing(event.target.value); setError(false) }}>
        <option value="" disabled>{t('pv.detected')}</option>
        {state.choices.map(path => <option key={path} value={path}>{path}</option>)}
      </select>}
      <TextInput id={id} autoFocus value={editing} placeholder={t('pv.vaultPath')} aria-label={t('pv.vaultPath')} maxLength={1024} disabled={busy}
        onChange={event => { setEditing(event.target.value); setError(false) }}
        onKeyDown={event => { if (event.key === 'Escape') setEditing(undefined) }} />
      <div className={css.actions}>
        {state.folder !== '' && <Button size="sm" disabled={busy} onClick={() => { void connect('') }}>{t('pv.disconnect')}</Button>}
        <span className={css.grow} />
        <Button size="sm" disabled={busy} onClick={() => { setEditing(undefined); setError(false) }}>{t('pv.cancel')}</Button>
        <Button size="sm" variant="primary" disabled={busy || editing.trim() === state.folder} onClick={() => { void connect(editing.trim()) }}>{t('pv.save')}</Button>
      </div>
    </>}
    <p>{error ? <span className={css.error} role="alert">{t('pv.vaultError')}</span> : t('pv.vaultHint')}</p>
  </section>
}

function details(point: ProfilePoint, t: T): string {
  const date = point.date === undefined ? undefined : new Date(`${point.date}T12:00:00`)
  const stamp = date !== undefined && Number.isFinite(date.getTime()) ? date.toLocaleDateString(t('pv.locale'), {
    month: 'short', day: 'numeric', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' as const }),
  }) : undefined
  return [point.basis && t(`pv.${point.basis}`), stamp].filter(Boolean).join(' · ')
}

function stateWord(state: ProfilePoint['state'], t: T): string {
  return state === 'answers' ? t('pv.answers') : t(`pv.${state}`)
}

function Point({ t, card, point, save, again }: { t: T; card: Card; point: ProfilePoint; save: Save; again(point: ProfilePoint): void }) {
  // `base` is the point as it read when editing began; when the file changes elsewhere, the new text shows below.
  const [editing, setEditing] = useState<{ text: string; state: PointState; base: string }>()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = async (text: string | null): Promise<void> => {
    setBusy(true)
    const saved = await save(card.file, text)
    setBusy(false)
    if (saved !== undefined) { setEditing(undefined); setConfirming(false) }
  }
  const remove = (): void => {
    // The last pending answer takes its file with it, as the settings editor does.
    void run(card.kind === 'answers' && card.total === 1 ? null : editPoint(card.file.text, point, null))
  }
  if (editing !== undefined) return <li className={css.point} data-editing="">
    <i className={css.dot} data-state={editing.state} aria-hidden="true" />
    <div className={css.editor}>
      {point.state !== 'answers' && <Segmented<PointState> label={t('pv.addState')} value={editing.state} disabled={busy}
        options={POINT_STATES.map(value => ({ value, label: t(`pv.${value}`) }))} onChange={state => { setEditing({ ...editing, state }) }} />}
      <TextArea autoFocus rows={2} aria-label={t('pv.editText')} value={editing.text} disabled={busy}
        onChange={event => { setEditing({ ...editing, text: event.target.value }) }}
        onKeyDown={event => { if (event.key === 'Escape') setEditing(undefined) }} />
      {point.text !== editing.base && <small className={css.now}>{t('pv.nowReads', { text: point.text })}</small>}
      <div className={css.actions}>
        <Button size="sm" disabled={busy} onClick={() => { setEditing(undefined) }}>{t('pv.cancel')}</Button>
        <Button size="sm" variant="primary" disabled={busy || editing.text.trim() === ''}
          onClick={() => { void run(editPoint(card.file.text, point, point.state === 'answers' ? { text: editing.text, state: 'answers' } : editing)) }}>
          {t('pv.save')}
        </Button>
      </div>
    </div>
  </li>
  const word = stateWord(point.state, t)
  const info = details(point, t)
  return <li className={css.point} data-citeciter-profile-point={point.id}>
    <i className={css.dot} data-state={point.state} role="img" aria-label={word} title={word} />
    <div className={css.text}>
      <span>{point.text}</span>
      {info !== '' && <small>{info}</small>}
    </div>
    <div className={css.tools} data-open={confirming || undefined}>
      {confirming ? <>
        <Button size="sm" disabled={busy} onClick={() => { setConfirming(false) }}>{t('pv.cancel')}</Button>
        <Button size="sm" variant="danger" disabled={busy} onClick={remove}>{t('pv.confirmDelete')}</Button>
      </> : <>
        <Button size="sm" onClick={() => { setEditing({ text: point.text, state: point.state === 'answers' ? 'knows' : point.state, base: point.text }) }}>{t('pv.edit')}</Button>
        <Button size="sm" onClick={() => { setConfirming(true) }}>{t('pv.delete')}</Button>
      </>}
    </div>
    {point.state === 'unsure' && !confirming && <button type="button" className={css.again} onClick={() => { again(point) }}>{t('pv.again')}</button>}
  </li>
}

function CardView({ t, card, save, again }: { t: T; card: Card; save: Save; again(point: ProfilePoint): void }) {
  const title = card.kind === 'general' ? t('pv.general') : card.kind === 'answers' ? t('pv.answers') : card.title
  const note = card.kind === 'general' ? t('pv.generalHint') : card.kind === 'answers' ? t('pv.answersHint')
    : [card.total === 1 ? t('pv.cardOne') : t('pv.cardCount', { count: card.total }), card.unsure > 0 && t('pv.cardUnsure', { count: card.unsure })].filter(Boolean).join(' · ')
  return <section className={css.card} data-citeciter-profile-card={card.name}>
    <header><h3>{title}</h3><small>{note}</small></header>
    <ul>{card.points.map(point => <Point key={point.id} t={t} card={card} point={point} save={save} again={again} />)}</ul>
  </section>
}

function Add({ t, cards, main, save, close }: { t: T; cards: readonly Card[]; main: ProfileBody; save: Save; close(): void }) {
  const subjects = cards.filter(card => card.kind === 'subject')
  const [text, setText] = useState('')
  const [state, setState] = useState<PointState>('unsure')
  const [target, setTarget] = useState<string>(subjects[0]?.name ?? 'profile')
  const [busy, setBusy] = useState(false)
  const file = target === 'profile' ? main : subjects.find(card => card.name === target)?.file ?? main
  const commit = async (): Promise<void> => {
    if (text.trim() === '' || busy) return
    setBusy(true)
    const saved = await save(file, withPoint(file, state, text, pointId()))
    setBusy(false)
    if (saved !== undefined) close()
  }
  return <form className={css.add} onSubmit={event => { event.preventDefault(); void commit() }}>
    <TextInput autoFocus value={text} maxLength={300} placeholder={t('pv.addText')} aria-label={t('pv.addText')} disabled={busy}
      onChange={event => { setText(event.target.value) }} onKeyDown={event => { if (event.key === 'Escape') close() }} />
    <div className={css.actions}>
      <Segmented<PointState> label={t('pv.addState')} value={state} disabled={busy}
        options={POINT_STATES.map(value => ({ value, label: t(`pv.${value}`) }))}
        onChange={next => { setState(next); if (next === 'prefers') setTarget('profile') }} />
      <select className={css.select} aria-label={t('pv.addTo')} value={target} disabled={busy} onChange={event => { setTarget(event.target.value) }}>
        {subjects.map(card => <option key={card.name} value={card.name}>{card.title}</option>)}
        <option value="profile">{t('pv.general')}</option>
      </select>
      <span className={css.grow} />
      <Button size="sm" disabled={busy} onClick={close}>{t('pv.cancel')}</Button>
      <Button size="sm" variant="primary" type="submit" disabled={busy || text.trim() === ''}>{t('pv.save')}</Button>
    </div>
  </form>
}

interface Subjects {
  readonly status: 'loading' | 'error' | 'ready'
  readonly files: readonly SubjectFile[]
}

export default function ProfileView({ t, services, prepareDraft, visible }: Props) {
  const { profile } = services
  const state = useSyncExternalStore(profile.state.subscribe, profile.state.getSnapshot)
  const [subjects, setSubjects] = useState<Subjects>({ status: 'loading', files: [] })
  const [filter, setFilter] = useState<PointFilter>('all')
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string>()
  const load = useCallback(async (): Promise<void> => {
    setSubjects(current => ({ ...current, status: current.status === 'ready' ? 'ready' : 'loading' }))
    try {
      const [entries] = await Promise.all([profile.list(), profile.load()])
      const files = await Promise.all(entries.map(async entry => ({ entry, file: await profile.read(entry.name) })))
      setSubjects({ status: 'ready', files })
    } catch (_loadFailed) {
      setSubjects(current => ({ ...current, status: 'error' }))
    }
  }, [profile])
  // Read again whenever the view is shown: the model or another window may have written meanwhile. No polling.
  useEffect(() => { if (visible) void load() }, [load, visible])
  const save: Save = useCallback(async (file, text) => {
    try {
      const saved = await profile.save({ name: file.name, revision: file.revision, text })
      setError(undefined)
      if (file.name !== 'profile') {
        setSubjects(current => ({
          ...current,
          files: saved.revision === '' ? current.files.filter(s => s.entry.name !== file.name)
            : current.files.map(s => s.entry.name === file.name ? { entry: { ...s.entry, updatedAt: Date.now() }, file: saved } : s),
        }))
      }
      return saved
    } catch (_saveFailed) {
      // The Host refuses a stale revision: show the new file and say so; the editor keeps what he typed.
      const fresh = await profile.read(file.name).catch((_unreadable: unknown) => undefined)
      setError(t(fresh !== undefined && fresh.revision !== file.revision ? 'pv.changed' : 'pv.saveError'))
      void load()
      return undefined
    }
  }, [profile, t, load])
  const again = useCallback((point: ProfilePoint): void => {
    void prepareDraft({ title: point.text.slice(0, 80), prompt: t('pv.againPrompt', { text: point.text }) })
  }, [prepareDraft, t])
  const main = state.main
  const cards = useMemo(() => main === undefined ? [] : cardsOf(main, subjects.files), [main, subjects.files])
  const shown = useMemo(() => narrowed(cards, filter, query), [cards, filter, query])
  const total = counts(cards)
  if (state.error || subjects.status === 'error') {
    return <div className={css.view}><p className={css.status} role="alert">{t('pv.loadError')} <Button size="sm" onClick={() => { void load() }}>{t('pv.retry')}</Button></p></div>
  }
  if (main === undefined) return <div className={css.view}><p className={css.status}>{t('pv.loading')}</p></div>
  return <div className={css.view} data-citeciter-page-profile="">
    <div className={css.layout}>
    <aside className={css.side}>
      <FocusBlock t={t} main={main} save={save} />
      <About t={t} main={main} save={save} />
      <Who t={t} profile={profile} />
      <Vault t={t} profile={profile} />
    </aside>
    <div className={css.main}>
      <div className={css.bar}>
        <div className={css.filters} role="group" aria-label={t('pv.filter')}>
          {FILTERS.map(value => <button key={value} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value) }}>
            {t(`pv.${value}`)}<b>{total[value]}</b>
          </button>)}
        </div>
        <span className={css.grow} />
        <label className={css.search}>
          <SearchIcon />
          <input type="search" value={query} placeholder={t('pv.search')} aria-label={t('pv.search')} onChange={event => { setQuery(event.target.value) }} />
        </label>
        <Button variant="outline" icon={<PlusIcon />} aria-expanded={adding} onClick={() => { setAdding(!adding) }}>{t('pv.add')}</Button>
      </div>
      {adding && <Add t={t} cards={cards} main={main} save={save} close={() => { setAdding(false) }} />}
      {error !== undefined && <p className={css.error} role="alert">{error}</p>}
      {subjects.status === 'loading' ? <p className={css.status}>{t('pv.loading')}</p>
        : cards.length === 0 ? <p className={css.empty}>{t('pv.empty')}</p>
        : shown.length === 0 ? <p className={css.empty}>{t('pv.noMatch')}</p>
        : <div className={css.cards}>{shown.map(card => <CardView key={card.name} t={t} card={card} save={save} again={again} />)}</div>}
    </div>
    </div>
  </div>
}
