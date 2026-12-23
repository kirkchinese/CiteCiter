/** The composition root injects this face into both the workspace and settings. */
import type { Context } from '@deepseek-ai/cordis'
import { createSnapshotStore, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { SyncedFields } from '../controller.ts'
import { readProfile, type ProfileBody, type ProfileEntry, type ProfileSave } from '../../shared/profile.ts'
import { Button } from '../ui/buttons.tsx'

interface State { main?: ProfileBody; editing: boolean; error: boolean }
export interface ProfileClient {
  updates: ObservableSnapshot<boolean>
  setUpdates(enabled: boolean): Promise<boolean>
  state: ObservableSnapshot<State>
  open(): void
  close(): void
  load(): Promise<void>
  list(): Promise<ProfileEntry[]>
  read(name: string): Promise<ProfileBody>
  save(file: ProfileSave): Promise<ProfileBody>
  vaults(): Promise<{ choices: string[]; folder: string }>
  connect(folder: string): Promise<boolean>
}
export interface ProfileProps { profile: ProfileClient; t: TranslateNS<'citeciter'>; teaching?: ReactNode }

export function createProfile(ctx: Context, config: SyncedFields): ProfileClient {
  const state = createSnapshotStore<State>({ editing: false, error: false })
  let latest = 0
  let folder = () => ''
  let connect = (_path: string) => Promise.resolve(false)
  let setUpdates = (_enabled: boolean) => Promise.resolve(false)
  ctx.inject(['configForms'], scope => {
    const form = scope.configForms.get<{ obsidianVault?: unknown }>('citeciter')
    folder = () => {
      const value = form.getSnapshot().value?.obsidianVault
      return typeof value === 'string' ? value : ''
    }
    connect = path => form.set('obsidianVault', path)
    setUpdates = enabled => scope.configForms.get<unknown>('citeciter').set('profileUpdates', enabled)
  })
  const read = async (name: string) => {
    const result = await ctx.remote.citeciter.profileRead({ name })
    if (!result.ok) throw new Error(result.error.message)
    return result.value
  }
  const load = async () => {
    const request = ++latest
    try {
      const main = await read('profile')
      if (request === latest) state.set({ ...state.getSnapshot(), main, error: false })
    } catch (_loadFailed) {
      if (request === latest) state.set({ ...state.getSnapshot(), error: true })
    }
  }
  return {
    state, read, load,
    updates: {
      getSnapshot: () => config.profileUpdates?.get() !== false,
      subscribe: listener => config.profileUpdates?.subscribe(listener) ?? (() => {}),
    },
    setUpdates: enabled => setUpdates(enabled),
    open() { state.set({ ...state.getSnapshot(), editing: true }); void load() },
    close() { state.set({ ...state.getSnapshot(), editing: false }) },
    async list() {
      const result = await ctx.remote.citeciter.profileList({})
      if (!result.ok) throw new Error(result.error.message)
      return result.value.files
    },
    async save(file) {
      const result = await ctx.remote.citeciter.profileSave(file)
      if (!result.ok) throw new Error(result.error.message)
      if (file.name === 'profile') {
        ++latest
        state.set({ ...state.getSnapshot(), main: result.value, error: false })
      } else await load()
      return result.value
    },
    async vaults() {
      const result = await ctx.remote.citeciter.profileVaults({})
      return { choices: result.ok ? result.value.vaults : [], folder: folder() }
    },
    async connect(path) {
      if (path && !(await ctx.remote.citeciter.profileValidateVault({ folder: path })).ok) return false
      return connect(path)
    },
  }
}

const Editor = lazy(() => import('./editor.tsx'))

function Profile({ profile, t, settings, teaching }: ProfileProps & { settings: boolean }) {
  const [keepFirst, keep] = useState(false)
  const state = useSyncExternalStore(profile.state.subscribe, profile.state.getSnapshot)
  useEffect(() => { void profile.load() }, [profile])
  if (state.error) return <p role="alert">{t('profile.loadError')} <Button size="sm" onClick={() => { void profile.load() }}>{t('profile.retry')}</Button></p>
  if (!state.main) return null
  const first = !settings && !state.editing
  if (first && !keepFirst && readProfile(state.main.text).focus) return null
  return <Suspense fallback={null}><Editor profile={profile} t={t} main={state.main} first={first} settings={settings} teaching={teaching} keep={keep} /></Suspense>
}

export function FocusCard(props: ProfileProps) { return <Profile {...props} settings={false} /> }
export function ProfileSettings(props: ProfileProps) { return <Profile {...props} settings /> }
