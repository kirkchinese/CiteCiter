import type { Context } from '@deepseek-ai/cordis'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { useSyncExternalStore } from 'react'
import type { NotesRefused, NotesSaved } from '../../shared/notes.ts'
import css from './save.module.css'

export { dictionaries } from './locale.ts'

type State = { status: 'saving'; message: string } | { status: 'confirm'; message: string }
  | { status: 'failed'; error: NotesRefused['refused'] | 'busy' } | ({ status: 'saved' } & NotesSaved)

function url(path: string) { return `obsidian://open?path=${encodeURIComponent(path)}` }

/** Menu and board share progress. Only explicit actions start a save, including retries after a lost connection. */
export function createNotes(ctx: Context, t: TranslateNS<'citeciterNotes' | 'citeciter'>, enabled: () => boolean) {
  const remote = ctx.remote.citeciter
  const notices = ctx.contextMenus
  const locale = ctx.locale
  const lifetime = new AbortController()
  const { signal } = lifetime
  const listeners = new Set<() => void>()
  const states = new Map<string, State>()
  let busy = false
  ctx.effect(() => () => { lifetime.abort(); listeners.clear(); states.clear() }, 'citeciter: note export')
  function subscribe(change: () => void) { listeners.add(change); return () => { listeners.delete(change) } }

  async function start(topicId: string, menu: boolean, confirmed = false): Promise<void> {
    if (signal.aborted) return
    if (busy) { notices.notify(t('busy'), false); return }
    busy = true
    function update(state: State) {
      if (signal.aborted) return
      states.set(topicId, state)
      for (const change of listeners) change()
      if (!menu) return
      const failureLabel = t('failed')
      switch (state.status) {
        case 'saving': notices.notify(state.message, true); break
        case 'failed': notices.notify(t(state.error), false, { label: t('retry'), failureLabel, run: () => start(topicId, true) }); break
        case 'confirm': notices.notify(state.message, true, { label: t('copy'), failureLabel, run: () => start(topicId, true, true) }); break
        case 'saved': notices.notify(state.omitted ? `${t('saved')} · ${t('omitted')}` : t('saved'), true, {
          label: t('open'), failureLabel, run: () => { window.open(url(state.path), '_blank', 'noopener,noreferrer') },
        }); break
      }
    }
    const failed = (error: NotesRefused['refused']) => update({ status: 'failed', error })
    let pending: string | undefined
    try {
      if (!enabled()) return failed('disabled')
      update({ status: 'saving', message: t('saving') })
      const language = locale.getSnapshot().active.startsWith('zh') ? 'zh' : 'en'
      const begin = await remote.notesBegin({ topicId, language, offset: new Date().getTimezoneOffset() }, signal)
      if (!begin.ok) return failed('expired')
      if ('refused' in begin.value) return failed(begin.value.refused)
      const { saveId, scenes, earlier } = begin.value
      pending = saveId
      if (earlier && !confirmed) {
        const date = new Date(`${earlier}T12:00:00`).toLocaleDateString(language, { month: 'long', day: 'numeric' })
        return update({ status: 'confirm', message: t('earlier', { date }) })
      }
      if (scenes.length) {
        const progress = (current: number) => update({ status: 'saving', message: t('pictures', { current, total: scenes.length }) })
        progress(1)
        try {
          const { pictures } = await import('./pictures.ts')
          for await (const { scene, png, index } of pictures(remote, topicId, scenes, signal)) {
            if (index) progress(index + 1)
            const sent = await remote.notesPicture({ saveId, scene, png }, signal)
            if (!sent.ok || 'refused' in sent.value) return failed('expired')
          }
        } catch (_rendererUnavailable) {
          // The Host counts every missing image and reports it in the note and in the save result.
          signal.throwIfAborted()
        }
      }
      const finish = await remote.notesFinish({ saveId }, signal)
      pending = undefined
      if (!finish.ok) return failed('expired')
      if ('refused' in finish.value) return failed(finish.value.refused)
      update({ status: 'saved', ...finish.value })
    } catch (_connectionLost) { failed('expired') }
    finally {
      if (pending) void remote.notesFinish({ saveId: pending, cancel: true }).catch((_disconnected: unknown) => undefined)
      busy = false
    }
  }

  function Button({ topicId }: { topicId: string }) {
    const state = useSyncExternalStore(subscribe, () => states.get(topicId))
    const save = (confirmed = false) => { void start(topicId, false, confirmed) }
    return <div className={css.row} role="status">
      {!state && <button type="button" onClick={() => save()}>{t('notes.save')}</button>}
      {state?.status === 'saving' && state.message}
      {state?.status === 'failed' && <>{t(state.error)}<button type="button" onClick={() => save()}>{t('retry')}</button></>}
      {state?.status === 'confirm' && <>{state.message}<button type="button" onClick={() => save(true)}>{t('copy')}</button></>}
      {state?.status === 'saved' && <>
        <a href={url(state.path)} title={state.path}>{t('saved')} · {t('open')}</a>
        <button type="button" onClick={() => save(true)}>{t('copy')}</button>
        {state.omitted && <span>{t('omitted')}</span>}
      </>}
    </div>
  }
  return { Button, start }
}
