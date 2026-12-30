/** Whether a board plays for the student; shared by the board and the rule that opens one by itself. */

/** Player states in which a board plays for the student. */
export const PLAYING: ReadonlySet<string> = new Set(['playing', 'buffering', 'waiting-teacher'])

/**
 * Whether a play request is done before it starts anything: a new lecture the board already plays, live or after an
 * earlier round, goes on where it is. A click always starts the call over.
 * @param request - the request.
 * @param state - the player's state now.
 * @returns true to drop the request.
 */
export function alreadyPlaying(request: { readonly fresh?: true | undefined }, state: string): boolean {
  return request.fresh === true && PLAYING.has(state)
}
