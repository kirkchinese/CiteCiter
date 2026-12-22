import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import { readSettings } from './model.ts'

/** Only the first opt-in fetches the teacher chunk. Its own dock watches subsequent on/off changes. */
export function onTeacherEnabled<T>(settings: ObservableSnapshot<{ status: string; value?: unknown }>, fallback: () => boolean,
  load: () => Promise<T>, install: (module: T) => void, failed: (error: unknown) => void): () => void {
  let loading = false
  let disposed = false
  const enabled = (): boolean => {
    const form = settings.getSnapshot()
    return form.status === 'ready' ? readSettings(form.value).teacherMarkers : fallback()
  }
  const check = (): void => {
    if (disposed || loading || !enabled()) return
    loading = true
    void load().then(module => {
      if (disposed) return
      if (!enabled()) { loading = false; return }
      install(module)
      stop()
    }).catch((error: unknown) => {
      loading = false
      if (!disposed) failed(error)
    })
  }
  const unsubscribe = settings.subscribe(check)
  const stop = (): void => {
    if (!disposed) unsubscribe()
    disposed = true
  }
  check()
  return stop
}
