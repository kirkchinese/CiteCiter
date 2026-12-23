/** The composition root injects this face into both the workspace and settings. */
import type { Context } from '@deepseek-ai/cordis'
import { createSnapshotStore, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import { lazyLocale } from '../locale-loader.ts'
import type { Props } from './profile-editor.tsx'
import type { CiterController, SyncedFields } from '../controller.ts'
import { readProfile, type ProfileBody, type ProfileEntry, type ProfileSave } from '../../shared/profile.ts'
import { Button } from '../ui/buttons.tsx'

interface State { main?: ProfileBody; editing: boolean; error: boolean }
export interface ProfileClient {
  Editor: ComponentType<Omit<Props, 't'>>
  updates: ObservableSnapshot<boolean>
  setUpdates(enabled: boolean): Promise<boolean>
  memory: ObservableSnapshot<boolean>
  memoryAvailable(): Promise<boolean>
  setMemory(enabled: boolean): Promise<boolean>
  tidy(title: string, prompt: string): Promise<boolean>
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
export interface ProfileProps { profile: ProfileClient; t: TranslateNS<'citeciter'>; teaching?: ReactNode; notes?: ReactNode }

export function createProfile(ctx: Context, config: SyncedFields, draft?: CiterController['draft']): ProfileClient {
  const register = lazyLocale(ctx, 'citeciterProfile')
  const Editor = lazy(async () => {
    const editor = await import('./profile-editor.tsx')
    const t = register(editor.dictionaries)
    return { default: (props: Omit<Props, 't'>) => <editor.default {...props} t={t} /> }
  })
  const state = createSnapshotStore<State>({ editing: false, error: false })
  let latest = 0
  let folder = () => ''
  let connect = (_path: string) => Promise.resolve(false)
  let setUpdates = (_enabled: boolean) => Promise.resolve(false)
  let setMemory = (_enabled: boolean) => Promise.resolve(false)
  ctx.inject(['configForms'], scope => {
    const form = scope.configForms.get<{ obsidianVault?: unknown }>('citeciter')
    folder = () => {
      const value = form.getSnapshot().value?.obsidianVault
      return typeof value === 'string' ? value : ''
    }
    connect = path => form.set('obsidianVault', path)
    setUpdates = enabled => scope.configForms.get<unknown>('citeciter').set('profileUpdates', enabled)
    setMemory = enabled => scope.configForms.get<unknown>('citeciter').set('profileMemory', enabled)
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
    state, read, load, Editor,
    updates: {
      getSnapshot: () => config.profileUpdates?.get() !== false,
      subscribe: listener => config.profileUpdates?.subscribe(listener) ?? (() => {}),
    },
    setUpdates: enabled => setUpdates(enabled),
    memory: {
      getSnapshot: () => config.profileMemory?.get() === true,
      subscribe: listener => config.profileMemory?.subscribe(listener) ?? (() => {}),
    },
    setMemory: enabled => setMemory(enabled),
    async memoryAvailable() {
      const sourceId = ctx.sidebarRight.mounted.getSnapshot()
      if (!sourceId) return false
      const result = await ctx.remote.citeciter.profileMemory({ sourceId })
      if (!result.ok) throw new Error(result.error.message)
      return result.value.available
    },
    async tidy(title, prompt) {
      const sourceId = ctx.sidebarRight.mounted.getSnapshot()
      if (!sourceId || !draft) return false
      const result = await ctx.remote.citeciter.prepare({ sourceId, target: 'new', title })
      if (!result.ok || ctx.sidebarRight.mounted.getSnapshot() !== sourceId) return false
      return (await draft({ sourceId, topicId: result.value.topicId, quote: '', prompt })).ok
    },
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

function Profile({ profile, t, settings, teaching, notes }: ProfileProps & { settings: boolean }) {
  const [keepFirst, keep] = useState(false)
  const state = useSyncExternalStore(profile.state.subscribe, profile.state.getSnapshot)
  useEffect(() => { void profile.load() }, [profile])
  if (state.error) return <p role="alert">{t('profile.loadError')} <Button size="sm" onClick={() => { void profile.load() }}>{t('profile.retry')}</Button></p>
  if (!state.main) return null
  const first = !settings && !state.editing
  if (first && !keepFirst && readProfile(state.main.text).focus) return null
  return <Suspense fallback={null}><profile.Editor profile={profile} main={state.main} first={first} settings={settings} teaching={teaching} notes={notes} keep={keep} /></Suspense>
}

export function FocusCard(props: ProfileProps) { return <Profile {...props} settings={false} /> }
export function ProfileSettings(props: ProfileProps) { return <Profile {...props} settings /> }
