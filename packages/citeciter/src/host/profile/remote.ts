import { Remote } from '@deepseek-ai/dsh-typert-protocol'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { SessionId } from '@deepseek-ai/dsh-session'
import type { ProfileAnswer, ProfileSave } from '../../shared/profile.ts'
import type { TopicRemoteClass } from '../remote.ts'
import { profileFeature } from './feature.ts'
import { MainMemory, memoryFolder } from './memory.ts'
import { ProfileStore } from './store.ts'
import { validateVault, vaultChoices } from './vault.ts'

/** Only the owner can review learner data, connect a vault, or submit a board answer. */
export function withProfile<B extends TopicRemoteClass>(Base: B) {
  return class ProfileRemote extends Base {
    readonly profiles = new ProfileStore(this.config.root)
    private readonly mainMemory = new MainMemory(resolveDshHome())

    constructor(...args: ConstructorParameters<TopicRemoteClass>) {
      super(...args)
      const memory = this.mainMemory
      this.feature(profileFeature(this.profiles, () => this.config.obsidianVault.get(), () => this.config.profileUpdates.get(),
        { index: memory, enabled: () => this.config.profileMemory.get() }))
      this.ctx.effect(() => () => memory.close(), 'citeciter: project memory')
      this.ctx.effect(() => () => this.profiles.settle(), 'citeciter: profile writes')
    }

    private profileOwner(signal: AbortSignal): void {
      signal.throwIfAborted()
      if (this.ctx.invocation?.peer?.principal.kind !== 'owner') throw new Error('Profile access denied')
    }

    @Remote('profileList')
    async profileList(_input: object, signal: AbortSignal) {
      this.profileOwner(signal)
      return { files: await this.profiles.list() }
    }
    @Remote('profileVaults')
    async profileVaults(_input: object, signal: AbortSignal) {
      this.profileOwner(signal)
      return { vaults: await vaultChoices() }
    }
    @Remote('profileMemory')
    async profileMemory({ sourceId }: { sourceId: string }, signal: AbortSignal) {
      this.profileOwner(signal)
      const session = this.ctx.sessions.get(SessionId(sourceId))
      if (!session || this.ctx.get('workingDirectory')?.host(session)) return { available: false }
      const cwd = this.ctx.get('workingDirectory')?.get(session) ?? session.header.cwd
      return { available: !!cwd && !!await memoryFolder(this.mainMemory.home, cwd) }
    }
    @Remote('profileValidateVault')
    async profileValidateVault({ folder }: { folder: string }, signal: AbortSignal) {
      this.profileOwner(signal)
      await validateVault(folder, this.profiles.dir)
      return { ok: true as const }
    }
    @Remote('profileRead')
    profileRead({ name }: { name: string }, signal: AbortSignal) {
      this.profileOwner(signal)
      return this.profiles.read(name)
    }
    @Remote('profileSave')
    profileSave(input: ProfileSave, signal: AbortSignal) {
      this.profileOwner(signal)
      return this.profiles.save(input)
    }
    @Remote('profileAnswer')
    async profileAnswer(input: ProfileAnswer, signal: AbortSignal) {
      this.profileOwner(signal)
      if (!this.topicHost.topic(input.topicId)) throw new Error('Unknown board Topic')
      await this.profiles.record(input)
      return { ok: true as const }
    }
  }
}
