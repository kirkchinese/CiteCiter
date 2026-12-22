/**
 * Citer settings: Topic defaults, selection actions, blackboard, teacher mode and advanced. Switches and choices write
 * at once; text fields write when they lose focus. Values are read field by field with defaults.
 */
import { useEffect, useId, useState, type ReactNode } from 'react'
import { BOARD_SPEEDS, nextPresetId, readSettings, type CiterPreset, type PresetDelivery } from '../model.ts'
import { Button, IconButton, Segmented, Switch, TextArea, TextInput } from '../ui/controls.tsx'
import { PlusIcon } from '../ui/icons.tsx'
import { ProfileSettings } from '../profile/index.tsx'
import type { SettingsSectionProps } from './settings-section.tsx'
import css from './settings.module.css'

/** What the section entry hands the page. */
export type SettingsPageProps = Pick<SettingsSectionProps, 'useSettings' | 'write' | 'defaultPresets' | 't' | 'MigrationSettings' | 'profile'>

type T = SettingsPageProps['t']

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

function Group({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <div className={css.group}>
      <h3 className={css.groupTitle}>{title}</h3>
      <div className={css.card}>{children}</div>
    </div>
  )
}

/** A text field that keeps its draft while focused and writes on blur. */
function BlurField({ value, label, placeholder, disabled, commit, multiline = false, className }: {
  readonly value: string
  readonly label: string
  readonly placeholder?: string | undefined
  readonly disabled: boolean
  readonly commit: (next: string) => void
  readonly multiline?: boolean
  readonly className?: string | undefined
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => { setDraft(value) }, [value])
  const blur = (): void => {
    if (draft !== value) commit(draft)
  }
  return multiline
    ? <TextArea className={className} aria-label={label} placeholder={placeholder} value={draft} disabled={disabled} rows={2}
        onChange={(event) => { setDraft(event.target.value) }} onBlur={blur} />
    : <TextInput className={className} aria-label={label} placeholder={placeholder} value={draft} disabled={disabled}
        onChange={(event) => { setDraft(event.target.value) }} onBlur={blur} />
}

function PresetEditor({ presets, disabled, save, t }: {
  readonly presets: readonly CiterPreset[]
  readonly disabled: boolean
  readonly save: (next: readonly CiterPreset[]) => void
  readonly t: T
}) {
  const change = (index: number, patch: Partial<CiterPreset>): void => {
    save(presets.map((preset, at) => at === index ? { ...preset, ...patch } : preset))
  }
  return (
    <>
      {presets.map((preset, index) => (
        <div key={preset.id} className={css.preset}>
          <BlurField value={preset.label} label={t('settings.presetLabel')} disabled={disabled}
            commit={(label) => { if (label.trim() !== '') change(index, { label: label.trim() }) }} />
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
          )} onClick={() => { save(presets.filter((_, at) => at !== index)) }} />
          <BlurField className={css.presetPrompt} multiline value={preset.prompt} label={t('settings.presetPrompt')}
            placeholder={t('settings.presetPrompt')} disabled={disabled} commit={(prompt) => { change(index, { prompt }) }} />
        </div>
      ))}
      <div className={css.presetFooter}>
        <Button size="sm" variant="outline" icon={<PlusIcon />} disabled={disabled || presets.length >= 12} onClick={() => {
          save([...presets, { id: nextPresetId(presets), label: t('settings.presetNew'), prompt: '', delivery: 'draft' }])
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
export default function SettingsPage({ useSettings, write, defaultPresets, t, MigrationSettings, profile }: SettingsPageProps) {
  const status = useSettings(form => form.status)
  const writable = useSettings(form => form.writable)
  const value = useSettings(form => form.value)
  const [error, setError] = useState<string | undefined>(undefined)
  const hintIds = { readOnly: useId(), voice: useId(), teacher: useId() }
  if (status === 'loading') return <p className={css.status}>{t('settings.loading')}</p>
  if (status === 'unavailable') return <p className={css.status}>{t('settings.unavailable')}</p>
  const settings = readSettings(value)
  const disabled = !writable
  const set = (field: string, next: unknown): void => {
    setError(undefined)
    write(field, next).then(
      (accepted) => { if (!accepted) setError(t('settings.saveFailed', { message: field })) },
      (failure: unknown) => { setError(t('settings.saveFailed', { message: failure instanceof Error ? failure.message : String(failure) })) },
    )
  }
  return (
    <section className={css.section} data-citeciter-settings="">
      <h2 className={css.title}>{t('settings.title')}</h2>
      {disabled && <p className={css.status}>{t('settings.readOnlyDocument')}</p>}
      <Group title={t('settings.topics')}>
        <Row label={t('settings.model')} hint={t('settings.modelHint')}>
          <BlurField className={css.field} value={settings.topicModel} label={t('settings.model')} disabled={disabled}
            commit={(model) => { set('topicModel', model.trim()) }} />
        </Row>
        <Row label={t('settings.readOnly')} hint={t('settings.readOnlyHint')} id={hintIds.readOnly}>
          <Switch label={t('settings.readOnly')} describedBy={hintIds.readOnly} disabled={disabled}
            checked={settings.topicPermission === 'read-only'}
            onChange={(on) => { set('topicPermission', on ? 'read-only' : 'inherit') }} />
        </Row>
      </Group>
      <ProfileSettings profile={profile} t={t} />
      <Group title={t('settings.presets')}>
        <p className={`${css.hint} ${css.cardNote}`}>{t('settings.presetsHint')}</p>
        <PresetEditor presets={settings.presets ?? defaultPresets()} disabled={disabled} t={t}
          save={(next) => { set('presets', next) }} />
      </Group>
      <Group title={t('settings.board')}>
        <Row label={t('settings.autoOpen')}>
          <Switch label={t('settings.autoOpen')} disabled={disabled} checked={settings.boardAutoOpen} onChange={(on) => { set('boardAutoOpen', on) }} />
        </Row>
        <Row label={t('settings.captions')}>
          <Switch label={t('settings.captions')} disabled={disabled} checked={settings.boardCaptions} onChange={(on) => { set('boardCaptions', on) }} />
        </Row>
        <Row label={t('settings.voice')} hint={t('settings.voiceHint')} id={hintIds.voice}>
          <Switch label={t('settings.voice')} describedBy={hintIds.voice} disabled={disabled} checked={settings.boardVoice} onChange={(on) => { set('boardVoice', on) }} />
        </Row>
        <Row label={t('settings.speed')}>
          <Segmented
            label={t('settings.speed')}
            disabled={disabled}
            value={String(settings.boardSpeed)}
            options={BOARD_SPEEDS.map(speed => ({ value: String(speed), label: `${String(speed)}×` }))}
            onChange={(speed) => { set('boardSpeed', Number(speed)) }}
          />
        </Row>
        <Row label={t('settings.timeout')}>
          <Segmented label={t('settings.timeout')} disabled={disabled} value={String(settings.boardCheckTimeout)}
            options={[15, 30, 60, 0].map(count => ({ value: String(count), label: count === 0 ? t('settings.off') : t('settings.seconds', { count }) }))}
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
      </Group>
      <Group title={t('settings.teacher')}>
        <Row label={t('settings.teacherMarkers')} hint={t('settings.teacherHint')} id={hintIds.teacher}>
          <Switch label={t('settings.teacherMarkers')} describedBy={hintIds.teacher} disabled={disabled} checked={settings.teacherMarkers}
            onChange={(on) => { set('teacherMarkers', on) }} />
        </Row>
      </Group>
      <Group title={t('settings.advanced')}>
        <Row label={t('settings.grace')}>
          <BlurField className={css.field} value={String(Math.round(settings.residencyGraceMs / 1000))} label={t('settings.grace')} disabled={disabled}
            commit={(seconds) => {
              const parsed = Number(seconds)
              if (Number.isFinite(parsed) && parsed >= 0) set('residencyGraceMs', Math.round(parsed * 1000))
            }} />
        </Row>
      </Group>
      <MigrationSettings />
      {error !== undefined && <p className={`${css.status} ${css.error}`} role="alert">{error}</p>}
    </section>
  )
}
