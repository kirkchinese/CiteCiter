import { Remote } from '@deepseek-ai/dsh-typert-protocol'
import type { TranslateReasoningInput, TranslateReasoningResult } from '../../shared/reasoning.ts'
import type { TopicRemoteClass } from '../remote.ts'
import { mountReasoningTranslation, ReasoningTranslationError, type ReasoningTranslation } from './mirror.ts'

/** DSH's reasoning translation for Topics, through Citer's instance of the host's translator. */
export function withReasoning<B extends TopicRemoteClass>(Base: B) {
  return class ReasoningRemote extends Base {
    readonly reasoning: ReasoningTranslation

    constructor(...args: ConstructorParameters<TopicRemoteClass>) {
      super(...args)
      this.reasoning = mountReasoningTranslation(this.ctx)
    }

    /** Only an open Topic: the bundle's own method serves every other conversation. */
    @Remote('translateReasoning')
    async translateReasoning(input: TranslateReasoningInput, signal: AbortSignal): Promise<TranslateReasoningResult> {
      if (this.topicHost.resident(input.topicId) === undefined) throw new ReasoningTranslationError('unavailable')
      return { text: await this.reasoning.translate(input, signal) }
    }
  }
}
