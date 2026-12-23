import { SessionId } from '@deepseek-ai/dsh-session'
import { Remote } from '@deepseek-ai/dsh-typert-protocol'
import type { NotesBegin, NotesFinish, NotesPicture } from '../../shared/notes.ts'
import type { BoardHost } from '../board/feature.ts'
import type { ProfileStore } from '../profile/store.ts'
import type { ReaderEvidence } from '../reader/evidence.ts'
import type { TopicRemoteClass } from '../remote.ts'
import { NoteLog } from './log.ts'
import { noteOwner, NoteSaves } from './saves.ts'

interface Sources { readonly profiles: ProfileStore; readonly board: BoardHost; readonly readerEvidence: ReaderEvidence }

/** Save the same committed board, reader citations and learner answers as the Topic, never a new model turn. */
export function withNotes<B extends TopicRemoteClass & (new (...args: any[]) => Sources)>(Base: B) {
  return class NotesRemote extends Base {
    readonly notes: NoteSaves

    constructor(...args: ConstructorParameters<TopicRemoteClass>) {
      super(...args)
      const fold = new NoteLog()
      this.notes = new NoteSaves({
        target: () => this.config.notesEnabled.get() === true ? {
          vault: this.config.obsidianVault.get(), folder: this.config.notesFolder.get(), profileDir: this.profiles.dir,
        } : undefined,
        assets: id => this.topicHost.assetsDir(id),
        exists: id => !!this.topicHost.topic(id),
        warn: message => this.ctx.logger.warn(message),
        snapshot: async ({ topicId, language }, date, signal) => {
          const lease = await this.topicHost.lease(topicId, signal)
          try {
            const topic = this.topicHost.topic(topicId)
            const lecture = this.board.lecture(topicId)
            if (!topic || (!lecture && !this.topicHost.paperTopic(topicId))) throw new Error('Unknown Topic')
            const source = this.ctx.sessions.get(SessionId(topic.sourceId))
            // Papers have a conversation and citations but no resident blackboard.
            const scenes = lecture ? (await lecture.committedState()).scenes : []
            const material = topic.code ? await this.topicHost.codeMaterial(topicId) : undefined
            const pending = scenes.length ? (await this.profiles.pending(topicId)).text : ''
            const conversation = await fold.read(topicId, scenes, pending, language, id => this.readerEvidence.answer(topicId, id), signal)
            return {
              topicId, language, date, title: topic.title, source: source && this.ctx.sessionTitle.get(source)?.title,
              paths: new Map(material?.files.map(file => [file.key, file.path])), ...conversation,
              // Do not retain engine history, prior states or loaded source code between RPCs.
              scenes: scenes.map(({ id, spec, endMs, beats }) => ({ id, endMs,
                spec: { title: spec.title, ...(spec.code && { code: { kind: spec.code.kind, n: spec.code.n } }) },
                beats: beats.map(({ id, spec: { say, chapter, then, code } }) => ({ id, spec: {
                  ...(say && { say }), ...(chapter && { chapter }), ...(then && { then }), ...(code && { code }),
                } })),
              })),
            }
          } finally { lease.release() }
        },
      })
      this.feature({ name: 'notes', fold, deleting: id => this.notes.deleting(id) })
      this.ctx.effect(() => () => this.notes.close(), 'citeciter: notes')
    }

    @Remote('notesBegin')
    notesBegin(input: NotesBegin, signal: AbortSignal) {
      return this.notes.begin(noteOwner(this.ctx.invocation?.peer, signal), input, signal)
    }

    @Remote('notesPicture')
    notesPicture(input: NotesPicture, signal: AbortSignal) {
      return this.notes.picture(noteOwner(this.ctx.invocation?.peer, signal), input)
    }

    @Remote('notesFinish')
    notesFinish(input: NotesFinish, signal: AbortSignal) {
      return this.notes.finish(noteOwner(this.ctx.invocation?.peer, signal), input, signal)
    }
  }
}
