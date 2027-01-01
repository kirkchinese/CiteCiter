/**
 * Host adaptation: DSH's optional reasoning translation inside Topics. The bundle's translator keeps requests and
 * results in the conversation's stored log, which it looks up through `sessionPersistence`. A Topic's log lies in
 * Citer's root, so the host's instance finds nothing and every Topic shows 翻译暂不可用. Citer runs a second instance of
 * that same plugin in its persistence domain (`../plugin-mirror.ts`), so a Topic's translations land in the Topic's
 * own log as the same plugin records. Without the bundle nothing runs.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type { TranslateReasoningInput } from '../../shared/reasoning.ts'
import { activeConfig, mirrorPlugin } from '../plugin-mirror.ts'

/** Host package of the translator and the package of its reasoning consumer, whose row holds the reader's choices. */
export const TRANSLATOR_PACKAGE = '@deepseek-ai/dsh-experimental-translator'
export const CONSUMER_PACKAGE = '@deepseek-ai/dsh-experimental-client-ui-cot-translation'

/** The parts of the translator service a Topic uses; the same in DSH 0.3 and 0.4. */
interface TranslatorView {
  resolve(request: { text: string; provider: string; targetLanguage: string; sourceLanguage?: string; sessionId: SessionId }): unknown
  translate(spec: unknown, signal: AbortSignal): Promise<string>
}

/** Raised for every refusal and failure; like the bundle's own method it never names the text or the provider's answer. */
export class ReasoningTranslationError extends Error {
  readonly reason: 'unavailable' | 'preferences' | 'failed'

  constructor(reason: 'unavailable' | 'preferences' | 'failed', options?: ErrorOptions) {
    super(`Reasoning translation ${reason}`, options)
    this.name = 'ReasoningTranslationError'
    this.reason = reason
  }
}

/** Translation of a Topic's reasoning through Citer's instance of the host's translator. */
export interface ReasoningTranslation {
  /** Whether Citer's instance is running, because the host's translator row is active. */
  readonly running: boolean
  /**
   * Translate one fragment of a Topic's reasoning, or return its saved result from the Topic's log.
   * @param input - the fragment with the provider and language the reader's bundle settings chose.
   * @param signal - the browser's cancellation.
   * @returns translated text; refuses choices other than the bundle's settings, as `cotTranslation.translate` does.
   */
  translate(input: TranslateReasoningInput, signal: AbortSignal): Promise<string>
}

/** A `Volatile<string>` of the consumer's configuration, read field by field. */
function volatileString(config: unknown, key: string): string | undefined {
  const field = typeof config === 'object' && config !== null ? (config as Record<string, unknown>)[key] : undefined
  const get = typeof field === 'object' && field !== null ? (field as { get?: unknown }).get : undefined
  if (typeof get !== 'function') return undefined
  const value: unknown = get.call(field)
  return typeof value === 'string' ? value : undefined
}

/**
 * Follow the host's translator row and keep Citer's instance in step with it.
 * @param ctx - context inside Citer's persistence domain; Citer's instance and its listener are released with it.
 * @returns the Topic-side translation.
 */
export function mountReasoningTranslation(ctx: Context): ReasoningTranslation {
  const mirror = mirrorPlugin(ctx, TRANSLATOR_PACKAGE, 'translator')
  return {
    get running() { return mirror.running },
    async translate(input, signal) {
      signal.throwIfAborted()
      await mirror.sync()
      signal.throwIfAborted()
      const translator = mirror.service() as TranslatorView | undefined
      const consumer = activeConfig(ctx, CONSUMER_PACKAGE)
      const provider = volatileString(consumer, 'provider'), targetLanguage = volatileString(consumer, 'targetLanguage')
      if (translator === undefined || provider === undefined || targetLanguage === undefined) {
        throw new ReasoningTranslationError('unavailable')
      }
      if ((input.provider ?? provider) !== provider || (targetLanguage !== 'auto' && input.targetLanguage !== targetLanguage)) {
        throw new ReasoningTranslationError('preferences')
      }
      try {
        const spec = translator.resolve({ text: input.text, provider, targetLanguage: input.targetLanguage,
          ...input.sourceLanguage === undefined ? {} : { sourceLanguage: input.sourceLanguage }, sessionId: input.topicId as SessionId })
        return await translator.translate(spec, signal)
      } catch (error) {
        signal.throwIfAborted()
        throw new ReasoningTranslationError('failed', { cause: error })
      }
    },
  }
}
