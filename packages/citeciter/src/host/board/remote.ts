/** Board methods of the `citeciter` namespace, added to the Topic core as a mixin. */
import { Remote } from '@deepseek-ai/dsh-typert-protocol'
import type { BoardScreenInput, CaptureReplyInput, LectureFrame, SpeakFrame, SpeakInput, SpeechInfo } from '../../shared/board.ts'
import type { TopicRemoteClass } from '../remote.ts'
import { BoardHost } from './feature.ts'

/** Add the board to the namespace: its feature on every Topic agent, the lecture stream, captures and narration. */
export function withBoard<B extends TopicRemoteClass>(Base: B) {
  return class BoardRemote extends Base {
    readonly board = new BoardHost({ ctx: this.ctx, topicHost: this.topicHost, voiceEnabled: () => this.config.boardVoice.get() === true })

    constructor(...args: ConstructorParameters<TopicRemoteClass>) {
      super(...args)
      this.ctx.effect(() => () => { this.board.close() }, 'citeciter: board lectures')
      this.feature(this.board.feature())
      this.feature(this.board.codeFeature())
    }

    /**
     * Follow a Topic's lecture; the stream holds the Topic resident like an open Topic tab.
     * @param input - the Topic.
     * @param signal - stream lifetime.
     * @yields a baseline, then deltas.
     */
    @Remote({ name: 'lecture', mode: 'stream' })
    async *lecture(input: { readonly topicId: string }, signal: AbortSignal): AsyncGenerator<LectureFrame> {
      const peer = this.ctx.invocation?.peer
      if (!peer) throw new Error('A board needs a connected window')
      const lifetime = AbortSignal.any([signal, peer.signal])
      const lease = await this.topicHost.lease(input.topicId, lifetime)
      try {
        yield* this.board.follow(input.topicId, lifetime, peer.id)
      } finally {
        lease.release()
      }
    }

    /** Transfer narration to this connection, not a window id supplied over the wire. */
    @Remote('claimVoice')
    async claimVoice(input: { readonly topicId: string }, signal: AbortSignal): Promise<{ ok: boolean }> {
      signal.throwIfAborted()
      const peer = this.ctx.invocation?.peer
      return { ok: !!peer && !peer.signal.aborted && this.board.claimVoice(input.topicId, peer.id) }
    }

    /** Only the owner of an open board can launch or revoke its separate viewing page. */
    @Remote('boardScreen')
    async boardScreen(input: BoardScreenInput, signal: AbortSignal): Promise<{ url: string | null }> {
      const peer = this.ctx.invocation?.peer
      if (peer?.principal.kind !== 'owner' || peer.signal.aborted) throw new Error('Board access denied')
      signal.throwIfAborted()
      if (input.options === null) {
        this.board.closeScreen(input.topicId, peer.id)
        return { url: null }
      }
      return { url: await this.board.openScreen(input.topicId, peer.id, input.options, AbortSignal.any([signal, peer.signal])) }
    }

    /** Frames an open board rendered for `board_inspect`. */
    @Remote('captureReply')
    async captureReply(input: CaptureReplyInput, signal: AbortSignal): Promise<{ ok: boolean }> {
      signal.throwIfAborted()
      return { ok: this.board.captured(input) }
    }

    /**
     * Narration audio for one beat.
     * @param input - Topic, text and optional voice.
     * @param signal - stops synthesis.
     * @yields the format, then PCM frames.
     */
    @Remote({ name: 'speak', mode: 'stream' })
    async *speak(input: SpeakInput, signal: AbortSignal): AsyncGenerator<SpeakFrame> {
      yield* this.board.speak(input, signal, this.ctx.invocation?.peer?.id)
    }

    /** What the speech provider offers, for the settings notice. */
    @Remote('speechInfo')
    async speechInfo(_input: Record<string, never>, signal: AbortSignal): Promise<SpeechInfo> {
      signal.throwIfAborted()
      return this.board.speechInfo()
    }
  }
}
