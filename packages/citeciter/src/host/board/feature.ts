/**
 * The board feature: one {@link TopicLecture} per resident Topic, rebuilt from the Topic log when the Topic becomes
 * resident and kept current by the log fold and the live tap. The Remote mixin (`remote.ts`) serves it.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import { LECTURE_PROMPT_SECTION } from '@citeciter/lecture-engine'
import { CODE_TOOL } from '../../shared/code.ts'
import { BOARD_TOOLS, type CaptureReplyInput, type LectureFrame, type ScreenOptions, type SpeakFrame, type SpeakInput, type SpeechInfo } from '../../shared/board.ts'
import { BoardScreen, type ScreenTimeouts } from './screen.ts'
import type { TopicFeature, TopicHost } from '../feature.ts'
import { spoken, TopicLecture } from './lecture.ts'
import { hostMath } from './math.ts'
import { speechInfo } from './speech.ts'
import { registerBoardTools } from './tools.ts'

/** What the board needs from the Remote service. */
export interface BoardHostOptions {
  readonly ctx: Context
  readonly topicHost: TopicHost
  /** Whether narration may be spoken (the `boardVoice` setting). */
  readonly voiceEnabled: () => boolean
  readonly screenTimeouts?: ScreenTimeouts
}

export class BoardHost {
  readonly #options: BoardHostOptions
  readonly #lectures = new Map<string, TopicLecture>()
  readonly #screens = new Map<string, BoardScreen>()

  constructor(options: BoardHostOptions) {
    this.#options = options
  }

  #warn = (message: string): void => {
    this.#options.ctx.logger.warn('board: %s', message)
  }

  #create(topicId: string): TopicLecture {
    this.#drop(topicId)
    const lecture = new TopicLecture({
      math: () => hostMath(this.#warn),
      counted: (counts) => {
        // Topics without a lecture keep the row field absent.
        this.#options.topicHost.decorate(topicId, { lecture: counts.beats === 0 ? undefined : counts })
      },
      warn: this.#warn,
    })
    this.#lectures.set(topicId, lecture)
    return lecture
  }

  #drop(topicId: string): void {
    this.#screens.get(topicId)?.close('released')
    this.#lectures.get(topicId)?.dispose()
    this.#lectures.delete(topicId)
  }

  /**
   * The resident lecture of a Topic.
   * @param topicId - Topic id.
   * @returns the lecture, or `undefined` while the Topic is cold.
   */
  lecture(topicId: string): TopicLecture | undefined {
    return this.#lectures.get(topicId)
  }

  /** The feature registered with the Topic runtime. */
  feature(): TopicFeature {
    return this.#feature(false)
  }

  /** A code Topic cannot call the ordinary board tool and write its own copy of the source. */
  codeFeature(): TopicFeature {
    return this.#feature(true)
  }

  #feature(code: boolean): TopicFeature {
    return {
      name: code ? 'code-board' : 'board',
      applies: record => (record.code !== undefined) === code,
      tools: [code ? CODE_TOOL : BOARD_TOOLS.lecture, BOARD_TOOLS.inspect],
      ...(code ? {} : { prompt: LECTURE_PROMPT_SECTION }),
      setup: (agentCtx, topic) => {
        if (code) {
          const { topicHost } = this.#options
          const { topicId } = topic
          const lecture = this.#lectures.get(topicId)!
          lecture.bindCode(topicHost.codeSource(topicId), () => topicHost.codeMaterial(topicId), key => topicHost.codeFile(topicId, key))
          agentCtx.effect(() => topicHost.onCodeMaterial(topicId, material => lecture.material(material)), 'citeciter: code material')
        }
        registerBoardTools(agentCtx, topic.topicId, () => this.#lectures.get(topic.topicId), code)
        agentCtx.on('agent/assistant-stream', ({ agent, frame }) => {
          if (agent !== topic.agent) return
          this.#lectures.get(topic.topicId)?.stream(frame)
        })
      },
      fold: {
        restored: (topicId, events) => {
          const lecture = this.#create(topicId)
          let changed = false
          for (const event of events) changed = lecture.fold(event) || changed
          if (changed) lecture.committed()
        },
        appended: (topicId, event) => {
          const lecture = this.#lectures.get(topicId)
          if (lecture !== undefined && lecture.fold(event)) lecture.committed()
        },
        released: (topicId) => { this.#drop(topicId) },
      },
      deleting: (topicId) => { this.#drop(topicId) },
    }
  }

  /**
   * Follow a resident Topic's lecture. The caller holds a residency lease for the stream's life.
   * @param topicId - Topic id.
   * @param signal - stream lifetime.
   * @yields a baseline, then deltas; the stream ends when the Topic leaves residency.
   */
  async *follow(topicId: string, signal: AbortSignal, peer: string): AsyncGenerator<LectureFrame> {
    const lecture = this.#lectures.get(topicId)
    if (lecture === undefined) throw new Error(`citeciter: Topic ${topicId} has no board`)
    yield* lecture.follow(signal, peer)
  }

  claimVoice(topicId: string, peer: string): boolean { return this.#lectures.get(topicId)?.claimVoice(peer) ?? false }

  /** Explicit launch only. The screen, not the originating DSH tab, owns the second lease. */
  async openScreen(topicId: string, peer: string, options: ScreenOptions, signal: AbortSignal): Promise<string> {
    const lecture = this.lecture(topicId)
    if (!lecture?.follows(peer)) throw new Error('Open the board first')
    const lease = await this.#options.topicHost.lease(topicId, signal)
    const screen = new BoardScreen({
      lecture, options, enabled: this.#options.voiceEnabled,
      speak: (text, id, lifetime) => this.speak({ topicId, text }, lifetime, id),
      release: expired => {
        if (this.#screens.get(topicId) === screen) {
          this.#screens.delete(topicId)
          lecture.screen(expired ? 'expired' : 'closed')
        }
        lease.release()
      },
    }, this.#options.screenTimeouts)
    try {
      signal.throwIfAborted()
      if (lecture !== this.lecture(topicId) || !lecture.follows(peer)) throw new Error('This board is closed')
      this.#screens.get(topicId)?.close('replaced')
      this.#screens.set(topicId, screen)
      lecture.screen('opening')
      const url = await screen.listen()
      signal.throwIfAborted()
      return url
    } catch (error) { screen.close('closed'); throw error }
  }

  closeScreen(topicId: string, peer: string): void {
    if (!this.lecture(topicId)?.follows(peer)) throw new Error('Open the board first')
    this.#screens.get(topicId)?.close('closed')
  }

  /**
   * Deliver frames a board rendered for an inspection.
   * @param input - the reply.
   * @returns whether an inspection was waiting for it.
   */
  captured(input: CaptureReplyInput): boolean {
    const reply = input.failure === undefined ? { frames: input.frames } : { frames: input.frames, failure: input.failure }
    return this.#lectures.get(input.topicId)?.captured(input.jobId, reply) ?? false
  }

  /** What the speech provider offers. */
  speechInfo(): SpeechInfo {
    return speechInfo(this.#options.ctx)
  }

  /**
   * Speak one narration of a Topic's lecture.
   * @param input - Topic, text and optional voice.
   * @param signal - stops synthesis.
   * @yields audio frames, or one `failed` frame.
   */
  async *speak(input: SpeakInput, signal: AbortSignal, peer: string | undefined): AsyncGenerator<SpeakFrame> {
    if (!this.#options.voiceEnabled()) {
      yield { type: 'failed', code: 'disabled', message: 'narration voice is off in Citer settings' }
      return
    }
    const lecture = this.#lectures.get(input.topicId)
    if (lecture === undefined || !lecture.says(input.text)) {
      yield { type: 'failed', code: 'text-rejected', message: 'only narration of this Topic\'s lecture is spoken' }
      return
    }
    if (peer === undefined || lecture.speaker(peer) !== 'here') {
      yield { type: 'failed', code: 'other-window', message: 'another window holds narration' }
      return
    }
    const transferred = () => ['elsewhere', 'browser'].includes(lecture.speaker(peer))
    for await (const frame of lecture.audio.read(this.#options.ctx, spoken(input.text), input.voice, signal, transferred)) {
      if (lecture.speaker(peer) !== 'here' || !this.#options.voiceEnabled()) return
      yield frame
    }
  }

  /** The service stops: end every follower. */
  close(): void {
    for (const topicId of [...this.#lectures.keys()]) this.#drop(topicId)
  }
}
