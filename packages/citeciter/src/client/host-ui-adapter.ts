import { t } from './i18n.ts'
import type { Context } from '@deepseek-ai/cordis'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { SettingsDescribeFace } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { SessionPendingInteraction } from '@deepseek-ai/dsh-client-ui-session/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** Preference operations supplied by the official DSH ConfigForm service. */
export interface SettingsForm<T> extends ObservableSnapshot<{ value: T | undefined; status: 'loading' | 'ready' | 'unavailable'; mode: 'host' | 'memory' }> {
  set(field: string, value: unknown): Promise<void>
  unset(field: string): Promise<void>
}
interface ModernForms { get<T>(namespace: string): SettingsForm<T>; describe(): SettingsDescribeFace }

/** Call only public preference services. The selected service owns binding teardown. */
export function hostSettings(ctx: Context): ModernForms {
  const forms = ctx.get('configForms') as ModernForms | undefined
  if (forms === undefined) throw new Error(t('panel.error.settingsUnavailable'))
  return forms
}

export type InteractionSnapshot = ReadonlyMap<SessionId, SessionPendingInteraction>

/** Native pending interactions are available independently of the optional status plugin. */
export function hostInteractions(ctx: Context): ObservableSnapshot<InteractionSnapshot> {
  const interactions = ctx.uiSession.pendingInteractions
  if (interactions === undefined) throw new Error(t('panel.error.approvalUnavailable'))
  return interactions
}
