/**
 * Citer settings: Topic defaults, selection actions, blackboard, teacher mode and advanced. Switches and choices write
 * at once; text fields write when they lose focus. Values are read field by field with defaults.
 */
import { useEffect, useId, useState, type ReactNode } from 'react'
import type { CiterPreset, PresetDelivery } from '../model.ts'
import { validNotesFolder } from '../../shared/notes.ts'
import { BOARD_SPEEDS, effortChoices, modelGroups, nextPresetId, readSettings, retentionMs, type TopicEffort } from './values.ts'
import { ENTRY_KEYS } from '../entries.ts'
import { Button, IconButton, Segmented, Switch, TextArea, TextInput } from '../ui/controls.tsx'
import { PlusIcon } from '../ui/icons.tsx'
import { ProfileSettings } from '../profile/index.tsx'
import type { SettingsSectionProps } from './settings-section.tsx'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './settings.module.css'

export { dictionaries } from './locale.ts'

/** What the section entry hands the page. */
export type SettingsPageProps = Pick<SettingsSectionProps, 'useSettings' | 'write' | 'writeEntry' | 'editPresets' | 'defaultPresets' | 'MigrationSettings' | 'profile' | 'catalog'>
  & { t: TranslateNS<'citeciter' | 'citeciterSettings'> }

type T = SettingsPageProps['t']

const PANES = ['teaching', 'topics', 'board', 'entries', 'profile', 'more'] as const

/** The model catalog while the Topic pane shows: `undefined` while loading, `null` when it failed. */
function useCatalog(catalog: SettingsPageProps['catalog'], shown: boolean): { readonly value: unknown; reload(): void } {
  const [value, setValue] = useState<unknown>()
  const [retry, load] = useState(0)
  useEffect(() => {
    if (!shown) return
    let active = true
    void catalog().then(result => { if (active) setValue(result ?? null) }, () => { if (active) setValue(null) })
    return () => { active = false }
  }, [catalog, retry, shown])
  return { value, reload: () => { load(n => n + 1) } }
}

function ModelPicker({ value, t, catalog, disabled, select }: Pick<SettingsPageProps, 't'> & {
  value: string; catalog: ReturnType<typeof useCatalog>; disabled: boolean; select(value: string): void
}) {
  const models = catalog.value === undefined ? undefined : catalog.value === null ? null : modelGroups(catalog.value)
  const missing = !!value && !models?.some(group => group.options.some(option => option.value === value))
  return <Row label={t('settings.model')} hint={t(models === null ? 'settings.noCatalog' : missing && models ? 'settings.missingModel' : 'settings.modelHint')}>
    <select className={css.picker} aria-label={t('settings.model')} disabled={disabled || models === undefined} value={value}
      onChange={e => select(e.target.value)}>
      <option value="">{t('settings.inheritModel')}</option>
      {missing && <option value={value} disabled>{value}</option>}
      {models?.map(group => <optgroup key={group.name} label={group.name}>
        {group.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </optgroup>)}
    </select>
    {models === null && <Button size="sm" onClick={catalog.reload}>{t('settings.retry')}</Button>}
  </Row>
}

/**
 * Effort of new Topics: the levels they can have, named as the composer names them. A stored level always shows and can
 * be cleared, and the hint says when it does nothing.
 */
function EffortPicker({ value, model, t, catalog, disabled, select }: Pick<SettingsPageProps, 't'> & {
  value: TopicEffort; model: string; catalog: ReturnType<typeof useCatalog>; disabled: boolean; select(value: TopicEffort): void
}) {
  const offered = catalog.value ? effortChoices(catalog.value, model) : []
  const missing = value !== 'inherit' && !offered.some(effort => effort.id === value)
  const levels = !missing ? offered : value === 'low' ? [{ id: value, name: 'Low' }, ...offered] : [...offered, { id: value, name: 'High' }]
  const hint = catalog.value && missing ? t('settings.effortMissing') : catalog.value && !offered.length ? t('settings.effortNone')
    : t('settings.effortHint') + (model ? '' : t('settings.effortFollows'))
  return <Row label={t('settings.effort')} hint={hint}>
    <Segmented<TopicEffort> label={t('settings.effort')} disabled={disabled || !levels.length} value={value}
      options={[{ value: 'inherit', label: t(model ? 'settings.effortModel' : 'settings.effortInherit') }, ...levels.map(effort => ({ value: effort.id, label: effort.name }))]}
      onChange={mode => { select(mode) }} />
  </Row>
}

function Row({ label, hint, children, id }: { readonly label: string; readonly hint?: string | undefined; readonly children: ReactNode; readonly id?: string | undefined }) {
  return (
    <div className={css.row}>
      <div className={css.text}>
        <span className={css.label}>{label}</span>
        {hint !== undefined && <span className={css.hint} id={id}>{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function Group({ title, children }: { readonly title?: string; readonly children: ReactNode }) {
  return (
    <div className={css.group}>
      {title && <h3 className={css.groupTitle}>{title}</h3>}
      <div className={css.card}>{children}</div>
    </div>
  )
}

/** A text field that keeps its draft while focused and writes on blur. */
function BlurField({ value, label, placeholder, disabled, commit, multiline = false, className, invalid }: {
  readonly value: string
  readonly label: string
  readonly placeholder?: string | undefined
  readonly disabled: boolean
  readonly commit: (next: string) => Promise<boolean> | undefined
  readonly invalid: string
  readonly multiline?: boolean
  readonly className?: string | undefined
}) {
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState(false)
  useEffect(() => { setDraft(value) }, [value])
  const blur = (): void => {
    if (draft === value) return
    const pending = commit(draft)
    setError(pending === undefined)
    if (!pending) setDraft(value)
    else void pending.then(ok => { if (!ok) setDraft(current => current === draft ? value : current) })
  }
  return <>{multiline
    ? <TextArea className={className} aria-label={label} placeholder={placeholder} value={draft} disabled={disabled} rows={2}
        onChange={(event) => { setDraft(event.target.value) }} onBlur={blur} />
    : <TextInput className={className} aria-label={label} placeholder={placeholder} value={draft} disabled={disabled}
        onChange={(event) => { setDraft(event.target.value) }} onBlur={blur} />}
    {error && <span className={css.invalid} role="alert">{invalid}</span>}
  </>
}

function PresetEditor({ presets, disabled, save, t }: {
  readonly presets: readonly CiterPreset[]
  readonly disabled: boolean
  readonly save: SettingsPageProps['editPresets']
  readonly t: T
}) {
  const change = (index: number, patch: Partial<CiterPreset>) => {
    const id = presets[index]?.id
    return save(current => current.map(preset => preset.id === id ? { ...preset, ...patch } : preset))
  }
  return (
    <>
      {presets.map((preset, index) => (
        <div key={preset.id} className={css.preset}>
          <BlurField value={preset.label} label={t('settings.presetLabel')} disabled={disabled}
            invalid={t('settings.invalidName')} commit={label => label.trim() && label.trim().length <= 40 ? change(index, { label: label.trim() }) : undefined} />
          <Segmented<PresetDelivery>
            label={t('settings.presetDelivery', { label: preset.label })}
            value={preset.delivery}
            disabled={disabled}
            options={[{ value: 'draft', label: t('settings.deliveryDraft') }, { value: 'send', label: t('settings.deliverySend') }]}
            onChange={(delivery) => { change(index, { delivery }) }}
          />
          <IconButton label={t('settings.presetRemove', { label: preset.label })} disabled={disabled || presets.length === 1} icon={(
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true">
              <path d="M3.5 4.5h9M6.5 4.5V3h3v1.5M5 4.5l.6 8.5h4.8l.6-8.5" />
            </svg>
          )} onClick={() => { void save(current => current.length > 1 ? current.filter(row => row.id !== preset.id) : current) }} />
          <BlurField className={css.presetPrompt} multiline value={preset.prompt} label={t('settings.presetPrompt')}
            placeholder={t('settings.presetPrompt')} disabled={disabled} invalid={t('settings.invalidPrompt')}
            commit={prompt => prompt.length <= 2000 ? change(index, { prompt }) : undefined} />
        </div>
      ))}
      <div className={css.presetFooter}>
        <Button size="sm" variant="outline" icon={<PlusIcon />} disabled={disabled || presets.length >= 12} onClick={() => {
          void save(current => current.length >= 12 ? current : [...current, { id: nextPresetId(current), label: t('settings.presetNew'), prompt: '', delivery: 'draft' }])
        }}>
          {t('settings.presetAdd')}
        </Button>
      </div>
    </>
  )
}

/**
 * Settings page.
 * @param props - the settings form hook, the write verb, default presets and the translator.
 * @returns the page.
 */
export default function SettingsPage({ useSettings, write, writeEntry, editPresets, defaultPresets, t, MigrationSettings, profile, catalog }: SettingsPageProps) {
  const [pane, setPane] = useState<typeof PANES[number]>('teaching')
  const status = useSettings(form => form.status)
  const writable = useSettings(form => form.writable)
  const value = useSettings(form => form.value)
  const [error, setError] = useState<string | undefined>(undefined)
  const hintIds = { readOnly: useId(), voice: useId(), teacher: useId(), followUps: useId(), changes: useId(), teach: useId() }
  const notesHintId = useId()
  const models = useCatalog(catalog, pane === 'topics')
  if (status === 'loading') return <p className={css.status}>{t('settings.loading')}</p>
  if (status === 'unavailable') return <p className={css.status}>{t('settings.unavailable')}</p>
  const settings = readSettings(value)
  const disabled = !writable
  const set = (field: string, next: unknown): Promise<boolean> => {
    setError(undefined)
    return write(field, next).then(
      (accepted) => { if (!accepted) setError(t('settings.saveFailed', { message: field })); return accepted },
      (failure: unknown) => { setError(t('settings.saveFailed', { message: failure instanceof Error ? failure.message : String(failure) })); return false },
    )
  }
  return (
    <section className={css.section} data-citeciter-settings="">
      <h2 className={css.title}>{t('settings.title')}</h2>
      <Segmented className={css.nav} label={t('settings.title')} value={pane} onChange={setPane}
        options={PANES.map(key => ({ value: key, label: t(`settings.${key}`) }))} />
      {disabled && <p className={css.status}>{t('settings.readOnlyDocument')}</p>}
      {pane === 'teaching' && <ProfileSettings profile={profile} t={t} teaching={<div className={css.lesson}>
        <Row label={t('settings.questions')}>
          <Segmented label={t('settings.questions')} disabled={disabled} value={settings.questions}
            options={(['focus', 'often', 'few', 'none'] as const).map(mode => ({ value: mode, label: t(`settings.${mode}`) }))}
            onChange={mode => { set('questions', mode) }} />
        </Row>
        <Row label={t('settings.lectureLength')} hint={t('settings.lengthHint')}>
          <Segmented label={t('settings.lectureLength')} disabled={disabled} value={settings.lectureLength}
            options={(['short', 'normal', 'long'] as const).map(mode => ({ value: mode, label: t(`settings.${mode}`) }))}
            onChange={mode => { set('lectureLength', mode) }} />
        </Row>
      </div>} />}
      {pane === 'topics' && <Group>
        <ModelPicker value={settings.topicModel} t={t} catalog={models} disabled={disabled} select={value => set('topicModel', value)} />
        <Row label={t('settings.askTarget')} hint={t('settings.targetHint')}>
          <Segmented label={t('settings.askTarget')} disabled={disabled} value={settings.askTarget}
            options={(['recent', 'new'] as const).map(mode => ({ value: mode, label: t(`settings.${mode}`) }))}
            onChange={mode => { set('askTarget', mode) }} />
        </Row>
        <Row label={t('settings.readOnly')} hint={t('settings.readOnlyHint')} id={hintIds.readOnly}>
          <Switch label={t('settings.readOnly')} describedBy={hintIds.readOnly} disabled={disabled}
            checked={settings.topicPermission === 'read-only'}
            onChange={(on) => { set('topicPermission', on ? 'read-only' : 'inherit') }} />
        </Row>
        <EffortPicker value={settings.topicEffort} model={settings.topicModel} t={t} catalog={models} disabled={disabled}
          select={effort => set('topicEffort', effort)} />
        <Row label={t('settings.followUps')} hint={t('settings.followUpsHint')} id={hintIds.followUps}>
          <Switch label={t('settings.followUps')} describedBy={hintIds.followUps} disabled={disabled}
            checked={settings.followUps} onChange={on => { set('followUps', on) }} />
        </Row>
        <Row label={t('settings.workspaceChanges')} hint={t('settings.workspaceChangesHint')}>
          <Segmented label={t('settings.workspaceChanges')} disabled={disabled} value={settings.workspaceChanges}
            options={(['off', 'files', 'diffs'] as const).map(mode => ({ value: mode, label: t(`settings.${mode}`) }))}
            onChange={mode => { set('workspaceChanges', mode) }} />
        </Row>
      </Group>}
      {pane === 'profile' && <ProfileSettings profile={profile} t={t} notes={<div className={css.lesson}>
        <Row label={t('notes.save')} id={notesHintId} hint={settings.obsidianVault
          ? t('settings.notesHint', { folder: settings.notesFolder }) : t('settings.notesDisconnected')}>
          <Switch label={t('notes.save')} describedBy={notesHintId} disabled={disabled || !settings.obsidianVault}
            checked={!!settings.obsidianVault && settings.notesEnabled} onChange={on => { set('notesEnabled', on) }} />
        </Row>
        <Row label={t('settings.notesFolder')}>
          <BlurField className={css.field} value={settings.notesFolder} label={t('settings.notesFolder')}
            disabled={disabled || !settings.obsidianVault} invalid={t('settings.notesInvalid')}
            commit={folder => validNotesFolder(folder) ? set('notesFolder', folder) : undefined} />
        </Row>
      </div>} />}
      {pane === 'entries' && <>
      <Group title={t('settings.entryTitle')}>
        {ENTRY_KEYS.map(key => <Row key={key} label={t(`settings.${key}`)}
          hint={key === 'changes' || key === 'teach' ? t(`settings.${key}Hint`) : undefined} id={key === 'teach' ? hintIds.teach : hintIds.changes}>
          <Switch label={t(`settings.${key}`)} disabled={disabled} checked={settings.entries[key]}
            describedBy={key === 'changes' || key === 'teach' ? hintIds[key] : undefined}
            onChange={enabled => {
              setError(undefined)
              void writeEntry(key, enabled).catch(() => false).then(ok => { if (!ok) setError(t('settings.saveFailed', { message: t(`settings.${key}`) })) })
            }} />
        </Row>)}
      </Group>
      <details className={css.disclosure}>
        <summary>{t('settings.presets')}</summary>
        <div className={css.card}>
        <p className={`${css.hint} ${css.cardNote}`}>{t('settings.presetsHint')}</p>
        <PresetEditor presets={settings.presets ?? defaultPresets()} disabled={disabled} t={t}
          save={async change => {
            const ok = await editPresets(change).catch(() => false)
            setError(ok ? undefined : t('settings.saveFailed', { message: t('settings.presets') }))
            return ok
          }} />
        </div>
      </details>
      <p className={css.status}>{t('settings.shortcutHint')}</p>
      </>}
      {pane === 'board' && <Group>
        <Row label={t('settings.placement')} hint={t('settings.placementHint')}>
          <Segmented label={t('settings.placement')} disabled={disabled} value={settings.boardPlacement}
            options={(['auto', 'float'] as const).map(mode => ({ value: mode, label: t(`settings.${mode}`) }))}
            onChange={mode => { set('boardPlacement', mode) }} />
        </Row>
        <Row label={t('settings.autoOpen')}>
          <Switch label={t('settings.autoOpen')} disabled={disabled} checked={settings.boardAutoOpen} onChange={(on) => { set('boardAutoOpen', on) }} />
        </Row>
        <Row label={t('settings.codeView')}>
          <Segmented label={t('settings.codeView')} disabled={disabled} value={settings.codeView}
            options={(['board', 'editor'] as const).map(mode => ({ value: mode, label: t(`settings.${mode}`) }))}
            onChange={mode => { set('codeView', mode) }} />
        </Row>
        <Row label={t('settings.captions')}>
          <Switch label={t('settings.captions')} disabled={disabled} checked={settings.boardCaptions} onChange={(on) => { set('boardCaptions', on) }} />
        </Row>
        <Row label={t('settings.voice')} hint={t('settings.voiceHint')} id={hintIds.voice}>
          <Switch label={t('settings.voice')} describedBy={hintIds.voice} disabled={disabled} checked={settings.boardVoice} onChange={(on) => { set('boardVoice', on) }} />
        </Row>
        <Row label={t('settings.speed')}>
          <select className={css.picker} aria-label={t('settings.speed')} disabled={disabled} value={settings.boardSpeed}
            onChange={event => { void set('boardSpeed', Number(event.target.value)) }}>
            {BOARD_SPEEDS.map(rate => <option key={rate} value={rate}>{rate}×</option>)}
          </select>
        </Row>
        <Row label={t('settings.timeout')}>
          <Segmented label={t('settings.timeout')} disabled={disabled} value={String(settings.boardCheckTimeout)}
            options={[15, 30, 60, 0].map(count => ({ value: String(count), label: count === 0 ? t('settings.wait') : t('settings.seconds', { count }) }))}
            onChange={seconds => { set('boardCheckTimeout', Number(seconds)) }} />
        </Row>
        <Row label={t('settings.motion')}>
          <Segmented<'full' | 'reduced'>
            label={t('settings.motion')}
            disabled={disabled}
            value={settings.boardMotion}
            options={[{ value: 'full', label: t('settings.motionFull') }, { value: 'reduced', label: t('settings.motionReduced') }]}
            onChange={(motion) => { set('boardMotion', motion) }}
          />
        </Row>
      </Group>}
      {pane === 'more' && <>
      <Group title={t('settings.teacher')}>
        <Row label={t('settings.teacherMarkers')} hint={t('settings.teacherHint')} id={hintIds.teacher}>
          <Switch label={t('settings.teacherMarkers')} describedBy={hintIds.teacher} disabled={disabled} checked={settings.teacherMarkers}
            onChange={(on) => { set('teacherMarkers', on) }} />
        </Row>
      </Group>
      <Group title={t('settings.advanced')}>
        <Row label={t('settings.grace')} hint={t('settings.graceHint')}>
          <BlurField className={css.field} value={String(settings.residencyGraceMs / 1000)} label={t('settings.grace')} disabled={disabled}
            invalid={t('settings.invalidSeconds')}
            commit={(seconds) => {
              const ms = retentionMs(seconds)
              return ms === undefined ? undefined : set('residencyGraceMs', ms)
            }} />
        </Row>
      </Group>
      <MigrationSettings />
      </>}
      {error !== undefined && <p className={`${css.status} ${css.error}`} role="alert">{error}</p>}
    </section>
  )
}
