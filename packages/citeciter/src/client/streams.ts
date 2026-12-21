/** Shared helpers for reconnecting Remote streams. */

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
