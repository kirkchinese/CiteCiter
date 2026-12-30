/** The board's Remote calls as the lazy board page uses them; built once from `ctx.remote` by `index.tsx`. */
import type { Context } from '@deepseek-ai/cordis'
import type { LecturePosition } from '@citeciter/lecture-engine/player'
import type { BoardScreenInput, CaptureReplyInput, LectureFrame, SpeakFrame, SpeakInput } from '../../shared/board.ts'
import type { ProfileAnswer } from '../../shared/profile.ts'
import type { CodeFileBody } from '../../shared/code.ts'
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

/** A board mounted in this window; DSH keeps the board of a hidden tab mounted, so it may be out of sight. */
export interface MountedBoard {
  readonly topicId: string
  readonly playing: boolean
  readonly visible: boolean
}

/** Board calls of one Topic. */
export interface BoardClient {
  /** Per-window resume positions. No narration, content or audio is retained. */
  readonly positions: Map<string, LecturePosition>
  readonly played: Map<string, number>
  /** The boards mounted in this window; each adds itself while it lives. */
  readonly boards: Set<MountedBoard>
  /** Follow a Topic's lecture; reconnects after a carrier loss or a Host restart. */
  lecture(topicId: string): LectureStream
  file(topicId: string, key: string, signal: AbortSignal): Promise<CodeFileBody>
  codeView?(mode: 'board' | 'editor'): Promise<boolean>
  /** Hand rendered frames to a waiting `board_inspect`. */
  captureReply?(input: CaptureReplyInput, signal: AbortSignal): Promise<void>
  /** Only a DSH page on the Host machine may open or close an external view. */
  screen?(input: BoardScreenInput): Promise<string | null>
  /** Narration audio of one beat; iteration ends after the last frame or a `failed` frame. */
  speak(input: SpeakInput, signal: AbortSignal): AsyncIterable<SpeakFrame>
  /** Persist the same volatile setting as the settings page. */
  voice(on: boolean): Promise<boolean>
  /** Absent in the isolated viewer: its speed belongs to that window alone. */
  speed?(rate: number): Promise<boolean>
  claimVoice(topicId: string): Promise<boolean>
  /** A local learning record; this never starts a model turn. */
  answer?(input: ProfileAnswer): Promise<boolean>
}

/**
 * Build the board client.
 * @param ctx - Client context with `remote.citeciter` mounted.
 * @returns the client.
 */
export function boardClient(ctx: Context): BoardClient {
  let writeVoice: ((on: boolean) => Promise<boolean>) | undefined
  let writeSpeed: ((rate: number) => Promise<boolean>) | undefined
  let writeView: BoardClient['codeView']
  ctx.inject(['configForms'], scope => {
    const form = scope.configForms.get<unknown>('citeciter')
    scope.effect(() => {
      writeVoice = on => form.set('boardVoice', on)
      writeSpeed = rate => form.set('boardSpeed', rate)
      writeView = view => form.set('codeView', view)
      return () => { writeVoice = undefined; writeSpeed = undefined; writeView = undefined }
    }, 'citeciter: voice setting')
  })
  return {
    async screen(input) {
      const result = await ctx.remote.citeciter.boardScreen(input)
      if (!result.ok) throw new Error(result.error.message)
      return result.value.url
    },
    positions: new Map(),
    codeView: view => writeView?.(view) ?? Promise.resolve(false),
    async file(topicId, file, signal) {
      const result = await ctx.remote.citeciter.codeFile({ topicId, file }, signal)
      if (!result.ok) throw new Error(result.error.message)
      return result.value
    },
    played: new Map(),
    boards: new Set(),
    voice: on => writeVoice?.(on) ?? Promise.resolve(false),
    speed: rate => writeSpeed?.(rate) ?? Promise.resolve(false),
    async claimVoice(topicId) {
      const result = await ctx.remote.citeciter.claimVoice({ topicId })
      return result.ok && result.value.ok
    },
    answer: async input => (await ctx.remote.citeciter.profileAnswer(input)).ok,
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
