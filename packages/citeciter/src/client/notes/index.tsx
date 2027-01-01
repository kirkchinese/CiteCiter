import type { Context } from '@deepseek-ai/cordis'
import { lazy, Suspense, useSyncExternalStore } from 'react'
import type { SyncedFields } from '../controller.ts'
import { lazyLocale } from '../locale-loader.ts'

/** Only the menu label and a lazy entry live in the first script. */
export function registerNotes(ctx: Context, config: SyncedFields) {
  const t = ctx.locale.bind('citeciter')
  const register = lazyLocale(ctx, 'citeciterNotes')
  const enabled = () => config.notesEnabled?.get() === true && !!config.obsidianVault?.get()
  const subscribe = (changed: () => void) => {
    const off = [config.notesEnabled, config.obsidianVault].map(field => field?.subscribe(changed))
    return () => { for (const stop of off) stop?.() }
  }
  const create = () => import('./save.tsx').then(module => module.createNotes(ctx, register(module.dictionaries), enabled))
  let instance: ReturnType<typeof create> | undefined
  const load = () => instance ??= create()
  const Button = lazy(async () => ({ default: (await load()).Button }))
  ctx.effect(() => ctx.contextMenus.register({
    id: 'citeciter.notes', target: 'citeciterTopic', order: -2,
    resolve: topic => enabled() && (topic.surface === 'workspace' || topic.surface === 'separate') ? [{
      id: 'citeciter.saveNote', label: t('notes.save'),
      run: () => { void load().then(client => client.start(topic.topicId, true)).catch(error => {
        instance = undefined
        ctx.contextMenus.notify(t('notice.actionFailed', { message: String(error) }), false)
      }) },
    }] : [],
  }), 'citeciter: save a note')
  return function SaveNote({ topicId }: { topicId: string }) {
    return useSyncExternalStore(subscribe, enabled) ? <Suspense fallback={null}><Button topicId={topicId} /></Suspense> : null
  }
}
