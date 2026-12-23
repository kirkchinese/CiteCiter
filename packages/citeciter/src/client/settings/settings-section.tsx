/** Citer's settings page entry: the page itself loads in its own chunk when Settings first shows it. */
import { lazy, Suspense, type ComponentType } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { ProfileClient } from '../profile/index.tsx'
import { lazyLocale } from '../locale-loader.ts'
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

/** Register the page's dictionary before the first render, once per plugin lifetime. */
export function settingsSection(ctx: Context) {
  const register = lazyLocale(ctx, 'citeciterSettings')
  const Page = lazy(async () => {
    const page = await import('./settings-page.tsx')
    const t = register(page.dictionaries)
    return { default: (props: SettingsSectionProps) => <page.default {...props} t={t} /> }
  })
  return function SettingsSection(props: SettingsSectionProps) {
    return <Suspense fallback={null}><Page {...props} /></Suspense>
  }
}
