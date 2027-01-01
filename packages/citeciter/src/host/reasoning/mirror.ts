/**
 * Host adaptation: DSH's optional reasoning translation inside Topics. The bundle's translator keeps requests and
 * results in the conversation's stored log, which it looks up through `sessionPersistence`. A Topic's log lies in
 * Citer's root, so the host's instance finds nothing and every Topic shows 翻译暂不可用. While the host's translator row
 * is active, a second instance of that same plugin runs in Citer's persistence domain with the row's configuration,
 * so a Topic's translations land in the Topic's own log as the same plugin records. Without the bundle nothing runs.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type { TranslateReasoningInput } from '../../shared/reasoning.ts'

/** Host package of the translator and the package of its reasoning consumer, whose row holds the reader's choices. */
export const TRANSLATOR_PACKAGE = '@deepseek-ai/dsh-experimental-translator'
export const CONSUMER_PACKAGE = '@deepseek-ai/dsh-experimental-client-ui-cot-translation'

/** `FiberState.ACTIVE` of Cordis, a `const enum` that erasable TypeScript cannot read. */
const ACTIVE = 2

/** The parts of a running fiber this module reads. */
interface FiberView { readonly state: number; readonly effectiveConfig: unknown; readonly entry?: EntryView | undefined }

/** The parts of a loader entry this module reads; another plugin owns it, so each field is checked before use. */
interface EntryView {
  readonly options: { readonly name?: unknown }
  readonly fiber?: FiberView | undefined
  readonly moduleNamespace?: unknown
}

/** The parts of the host's plugin loader this module reads. */
interface LoaderView {
  entries(): Iterable<EntryView>
  unwrapExports(exports: unknown): unknown
}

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

function loaderOf(ctx: Context): LoaderView | undefined {
  const loader = ctx.get('loader') as Partial<LoaderView> | undefined
  return typeof loader?.entries === 'function' && typeof loader.unwrapExports === 'function' ? loader as LoaderView : undefined
}

function activeEntry(loader: LoaderView | undefined, name: string): EntryView | undefined {
  if (loader === undefined) return undefined
  for (const entry of loader.entries()) if (entry.options.name === name && entry.fiber?.state === ACTIVE) return entry
  return undefined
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
  // An own `translator` realm, so Citer's instance never replaces or meets the host's service of that name.
  const domain = ctx.isolate('translator')
  let mirrored: { source: FiberView; config: unknown; fiber: { dispose(): Promise<unknown> } } | undefined
  let queued = false
  // Steps run one after another, so an old instance has left before the next one registers the service name.
  let steps: Promise<void> = Promise.resolve()

  const step = async (): Promise<void> => {
    const entry = activeEntry(loaderOf(ctx), TRANSLATOR_PACKAGE)
    const source = entry?.fiber
    if (mirrored !== undefined && (mirrored.source !== source || mirrored.config !== source?.effectiveConfig)) {
      const old = mirrored
      mirrored = undefined
      await old.fiber.dispose()
    }
    if (ctx.fiber.uid === null || entry === undefined || source === undefined || mirrored !== undefined) return
    const plugin = loaderOf(ctx)?.unwrapExports(entry.moduleNamespace)
    if (typeof plugin !== 'function') return
    const fiber = domain.plugin(plugin as never, source.effectiveConfig as never)
    mirrored = { source, config: source.effectiveConfig, fiber }
    await fiber
  }
  const sync = (): Promise<void> => {
    queued = false
    return steps = steps.then(step).catch((error: unknown) => { ctx.logger.warn('citeciter: could not mirror the reasoning translator: %s', String(error)) })
  }
  // State changes of any fiber arrive here; only the translator's row matters, and the check runs once per microtask.
  // A restart for new configuration publishes the configuration after its last state change, so a request checks again.
  ctx.on('internal/status', (fiber) => {
    if ((fiber as unknown as FiberView).entry?.options.name !== TRANSLATOR_PACKAGE || queued) return
    queued = true
    queueMicrotask(() => { void sync() })
  })
  void sync()

  return {
    get running() { return mirrored !== undefined && domain.get('translator') !== undefined },
    async translate(input, signal) {
      signal.throwIfAborted()
      await sync()
      signal.throwIfAborted()
      const translator = domain.get('translator') as TranslatorView | undefined
      const consumer = activeEntry(loaderOf(ctx), CONSUMER_PACKAGE)?.fiber?.effectiveConfig
      const provider = volatileString(consumer, 'provider'), targetLanguage = volatileString(consumer, 'targetLanguage')
      if (mirrored === undefined || translator === undefined || provider === undefined || targetLanguage === undefined) {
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
