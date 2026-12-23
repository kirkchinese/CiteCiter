/** Use DSH's shared popup. Its MenuAction has an icon seat, but no checkbox or radio field. */
import type { MenuAction } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { readSettings } from '../settings/values.ts'

export function optionActions(form: ConfigForm<unknown>, t: TranslateNS<'citeciter'>): MenuAction[] {
  const { value, status, writable } = form.getSnapshot()
  const { followUps, workspaceChanges, questions } = readSettings(value)
  const disabled = status !== 'ready' || !writable
  const item = (label: string, field: string, next: string | boolean, checked: boolean): MenuAction => ({
    id: `citeciter.${field}.${next}`, label, disabled,
    ...checked ? { icon: { key: 'citeciter.checked' } } : {},
    failureLabel: t('settings.saveFailed', { message: label }),
    async run() {
      if (!(await form.set(field, next))) throw new Error('Citer setting was not saved')
    },
  })
  return [
    item(t('settings.followUps'), 'followUps', !followUps, followUps),
    { id: 'citeciter.questions', label: t('settings.questions'), disabled,
      children: (['focus', 'often', 'few', 'none'] as const).map(mode => item(t(`settings.${mode}`), 'questions', mode, mode === questions)) },
    { id: 'citeciter.workspaceChanges', label: t('settings.workspaceChanges'), disabled,
      children: (['off', 'files', 'diffs'] as const).map(mode => item(t(`settings.${mode}`), 'workspaceChanges', mode, mode === workspaceChanges)) },
  ]
}
