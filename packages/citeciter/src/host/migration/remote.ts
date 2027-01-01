import { Remote } from '@deepseek-ai/dsh-typert-protocol'
import type { MigrationFrame, MigrationInput } from '../../shared/migration.ts'
import type { ReaderViews } from '../reader/views.ts'
import type { TopicRemoteClass } from '../remote.ts'
import { Migration } from './migration.ts'

/** Mount outside the reader mixin to publish migrated documents through the same live library. */
export function withMigration<B extends TopicRemoteClass & (new (...args: any[]) => { readonly reader: ReaderViews })>(Base: B) {
  return class MigrationRemote extends Base {
    readonly importer = new Migration(this.ctx, this.topicHost, this.reader.library)

    constructor(...args: ConstructorParameters<TopicRemoteClass>) {
      super(...args)
      this.ctx.effect(() => () => this.importer.close(), 'citeciter: migration')
      this.feature({ name: 'migration', deleting: id => this.importer.deleting(id) })
    }

    @Remote('migrationStatus')
    migrationStatus(_input: Record<string, never>, signal: AbortSignal) {
      signal.throwIfAborted()
      return this.importer.status()
    }

    @Remote('migrationDismiss')
    migrationDismiss(_input: Record<string, never>, signal: AbortSignal) {
      signal.throwIfAborted()
      return this.importer.dismiss()
    }

    @Remote('migrationIssues')
    migrationIssues(_input: Record<string, never>, signal: AbortSignal) {
      return this.importer.issues(signal)
    }

    @Remote({ name: 'migration', mode: 'stream' })
    async *migration(input: MigrationInput, signal: AbortSignal): AsyncGenerator<MigrationFrame> {
      yield* this.importer.run(input, signal)
    }

    @Remote('migrationDetails')
    migrationDetails(input: { topicId: string }, signal: AbortSignal) {
      signal.throwIfAborted()
      return this.importer.details(input.topicId)
    }
  }
}
