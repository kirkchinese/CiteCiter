/**
 * Whether a Session holds input that was sent and is not settled yet, across DSH's Session snapshot shapes: up to 0.4.0
 * it lists local echoes in `pendingSubmissions`; from 0.4.1 `inbox.hasUnsettled` covers those echoes and the Host Inbox.
 * The shape decides, never a version number.
 */

/** The fields either shape may carry. */
interface UnsettledShape {
  readonly pendingSubmissions?: readonly unknown[]
  readonly inbox?: { readonly hasUnsettled?: boolean }
}

/**
 * @param session - a DSH client `SessionSnapshot`.
 * @returns true between sending a message and the Host settling it, so a Topic does not fall back to its starters.
 */
export function hasUnsettledInput(session: object): boolean {
  const shape = session as UnsettledShape
  return shape.inbox?.hasUnsettled === true || (shape.pendingSubmissions?.length ?? 0) > 0
}
