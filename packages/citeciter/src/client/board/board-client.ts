/** The board's Remote calls as the lazy board page uses them; built once from `ctx.remote` by `index.tsx`. */
import type { Context } from '@deepseek-ai/cordis'
import type { CaptureReplyInput, LectureFrame, SpeakFrame, SpeakInput } from '../../shared/board.ts'
import { carrierLost } from '../streams.ts'

/** One delivered `lecture` frame (the shape of `RemoteStreamItem`). */
export interface LectureItem {
  readonly value: LectureFrame
  /** Mark the generation's baseline as accepted. */
  accept(): void
}

/** The reconnecting `lecture` stream (the shape of `RemoteStream`). */
export interface LectureStream extends AsyncIterable<LectureItem> {
  dispose(): Promise<void>
}

/** Board calls of one Topic. */
export interface BoardClient {
  /** Follow a Topic's lecture; reconnects after a carrier loss or a Host restart. */
  lecture(topicId: string): LectureStream
  /** Hand rendered frames to a waiting `board_inspect`. */
  captureReply(input: CaptureReplyInput, signal: AbortSignal): Promise<void>
  /** Narration audio of one beat; iteration ends after the last frame or a `failed` frame. */
  speak(input: SpeakInput, signal: AbortSignal): AsyncIterable<SpeakFrame>
}

/**
 * Build the board client.
 * @param ctx - Client context with `remote.citeciter` mounted.
 * @returns the client.
 */
export function boardClient(ctx: Context): BoardClient {
  return {
    lecture: topicId => ctx.remote.$stream<LectureFrame>({
      name: `citeciter lecture ${topicId}`,
      open: signal => ctx.remote.citeciter.lecture({ topicId }, signal),
      // The Host ends a lecture stream when the Topic leaves residency; reopening restores it.
      ended: () => carrierLost('citeciter lecture stream ended'),
    }),
    async captureReply(input, signal) {
      const result = await ctx.remote.citeciter.captureReply(input, signal)
      if (!result.ok) throw new Error(result.error.message)
    },
    speak: (input, signal) => ctx.remote.citeciter.speak(input, signal),
  }
}
