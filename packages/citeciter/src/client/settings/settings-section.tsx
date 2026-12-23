/** Citer's settings page entry: the page itself loads in its own chunk when Settings first shows it. */
import { lazy, Suspense, type ComponentType } from 'react'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { ProfileClient } from '../profile/index.tsx'
import type { EntryKey } from '../entries.ts'
import type { CiterPreset } from '../model.ts'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'

/** Settings form of the Citer Host entry, injected as a hook. */
export interface SettingsInjected {
  readonly hooks: { readonly settings: ConfigForm<unknown> }
  readonly MigrationSettings: ComponentType
  readonly profile: ProfileClient
  catalog(): Promise<unknown>
  /** Write one field; resolves whether the Host accepted it. */
  write(field: string, value: unknown): Promise<boolean>
  writeEntry(key: EntryKey, value: boolean): Promise<boolean>
  editPresets(change: (presets: readonly CiterPreset[]) => readonly CiterPreset[]): Promise<boolean>
  /** Localized default presets, shown until the user saves a list. */
  defaultPresets(): readonly { readonly id: string; readonly label: string; readonly prompt: string; readonly delivery: 'draft' | 'send' }[]
}

/** Full props of the settings section. */
export type SettingsSectionProps = PropsRuntime<'settings.section'> & InjectFace<SettingsInjected> & PropsLocale<'citeciter'>

const SettingsPage = lazy(() => import('./settings-page.tsx'))

/**
 * Settings section body.
 * @param props - the form hook, the write verb and the translator.
 * @returns the page once its chunk loaded.
 */
export function SettingsSection(props: SettingsSectionProps) {
  return (
    <Suspense fallback={null}>
      <SettingsPage useSettings={props.useSettings} write={props.write} defaultPresets={props.defaultPresets} t={props.t}
        MigrationSettings={props.MigrationSettings} profile={props.profile} catalog={props.catalog} writeEntry={props.writeEntry} editPresets={props.editPresets} />
    </Suspense>
  )
}
