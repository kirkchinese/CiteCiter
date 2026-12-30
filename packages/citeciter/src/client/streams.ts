/** Shared helpers for reconnecting Remote streams and for the words of a failed call. */
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'

/**
 * Error that makes `ctx.remote.$stream` open a new generation instead of ending: a Citer stream only ends when the
 * Host goes away (restart, plugin reload), and the consumer still wants the data afterwards.
 * @param message - diagnostic text.
 * @returns an error with the carrier-loss code.
 */
export function carrierLost(message: string): Error & { readonly code: 'gateway/carrier-lost' } {
  return Object.assign(new Error(message), { code: 'gateway/carrier-lost' as const })
}

/**
 * Readable text of a stream or call failure.
 * @param error - thrown value.
 * @returns its message.
 */
export function failureText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Whether a call failed because it never reached the Host. A lost connection has no code of its own: DSH's gateway
 * client (`carrierFailure`) folds it into `gateway/internal` with this diagnostic text, which says nothing to a reader.
 */
export const unreachable = (error: unknown): boolean => /^client api: \S+ (?:failed: |has no active Connection)/u.test(failureText(error))

/**
 * Why a call failed, in words for a notice.
 * @param t - translator with the `citeciter` namespace.
 * @param error - thrown value or the error of a failed Remote result.
 * @returns the sentence to put into the notice.
 */
export function failureReason(t: TranslateNS<'citeciter'>, error: unknown): string {
  return unreachable(error) ? t('notice.unreachable') : failureText(error)
}
