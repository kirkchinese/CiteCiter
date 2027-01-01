import { Remote } from '@deepseek-ai/dsh-typert-protocol'
import type { TeacherFrame, TeacherInput } from '../../shared/teacher.ts'
import type { TopicRemoteClass } from '../remote.ts'
import { TeacherFeed } from './feed.ts'

/** The listener sees only committed source events. The feed does no detection without an enabled watch. */
export function withTeacher<B extends TopicRemoteClass>(Base: B) {
  return class TeacherRemote extends Base {
    readonly teacherFeed = new TeacherFeed(() => this.config.teacherMarkers.get())

    constructor(...args: ConstructorParameters<TopicRemoteClass>) {
      super(...args)
      this.feature({ name: 'teacher', evidence: this.teacherFeed })
      this.ctx.effect(() => () => this.teacherFeed.close(), 'citeciter: teacher watches')
      this.ctx.on('session/event', (session, event) => {
        if (session.header.origin === 'side' || session.header.origin === 'subagent') return
        this.teacherFeed.append(session.id, event)
      })
    }

    @Remote({ name: 'teacher', mode: 'stream' })
    async *teacher({ sourceId }: TeacherInput, signal: AbortSignal): AsyncGenerator<TeacherFrame> {
      const peer = this.ctx.invocation?.peer
      if (peer?.principal.kind !== 'owner') throw new Error('Teacher access denied')
      yield* this.teacherFeed.follow(sourceId, peer.id, AbortSignal.any([signal, peer.signal]))
    }
  }
}
