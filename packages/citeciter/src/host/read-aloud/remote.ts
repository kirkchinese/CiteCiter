import { Remote } from '@deepseek-ai/dsh-typert-protocol'
import type { ReadAloudFrame, ReadAloudPlan, ReadAloudSegment, ReadAloudTarget } from '../../shared/read-aloud.ts'
import type { TopicHost } from '../feature.ts'
import type { TopicRemoteClass } from '../remote.ts'
import { mountReadAloud, type TopicReadAloud } from './speech.ts'

/** Only a Topic, open or not: the bundle's own method serves every other conversation. */
function topicOnly(host: TopicHost, sessionId: string): void {
  if (host.topic(sessionId) === undefined) throw new Error('Not a Topic')
}

/** DSH's read-aloud for Topics, through Citer's instance of the host's controller. */
export function withReadAloud<B extends TopicRemoteClass>(Base: B) {
  return class ReadAloudRemote extends Base {
    readonly readAloud: TopicReadAloud

    constructor(...args: ConstructorParameters<TopicRemoteClass>) {
      super(...args)
      this.readAloud = mountReadAloud(this.ctx)
    }

    @Remote('readAloudPlan')
    async readAloudPlan(input: ReadAloudTarget, signal: AbortSignal): Promise<ReadAloudPlan> {
      topicOnly(this.topicHost, input.sessionId)
      return await this.readAloud.plan(input, signal)
    }

    @Remote({ name: 'readAloudSynthesize', mode: 'stream' })
    async *readAloudSynthesize(input: ReadAloudSegment, signal: AbortSignal): AsyncGenerator<ReadAloudFrame> {
      topicOnly(this.topicHost, input.sessionId)
      yield* this.readAloud.synthesize(input, signal)
    }
  }
}
