/**
 * Board Remote contracts: the lecture follow stream, capture replies for vision self-checks, and narration audio.
 * These schemas check the envelope at the wire; the lazy board chunk checks lecture content with the engine
 * (`checkMeta`, beat shapes) before the player sees it, which keeps the engine out of the initial client script.
 */
import { z } from 'zod'
import { sessionIdSchema as sessionId } from './ids.ts'
import type { MethodSpec } from './remote-spec.ts'
import { codeMaterialSchema } from './code.ts'
const callId = z.string().min(1).max(200)
const record = z.record(z.string(), z.unknown())

/** The Topic turn a call belongs to: a later turn is a new question, and its lecture plays from its own first step. */
const turn = z.int().nonnegative().optional()

/** A committed `board_lecture` call: its arguments and the pinned resolution from its result meta. */
const feedCall = z.strictObject({ callId, turn, args: record, meta: record })

/** A successful legacy `blackboard_apply` call (arguments only). */
const legacyCall = z.strictObject({ callId, args: z.unknown() })

/** A beat the live tap accepted while the model was still writing the call. */
const liveBeat = z.strictObject({
  callId,
  turn,
  scene: record.optional(),
  replaceFrom: z.string().min(1).max(40).optional(),
  spec: record,
  resolved: record,
})

/** A request to render committed board moments for a vision-capable model's self-check. */
const captureJob = z.strictObject({
  jobId: z.uuid(),
  /** Global lecture times in ms, at most four. */
  at: z.array(z.number().nonnegative().max(24 * 3600_000)).min(1).max(4),
  width: z.int().min(320).max(1920),
  height: z.int().min(180).max(1080),
})

const speaker = z.enum(['here', 'elsewhere', 'available', 'browser'])
const screenState = z.enum(['closed', 'opening', 'connected', 'disconnected', 'expired'])
const screenOptions = z.strictObject({
  codeView: z.enum(['board', 'editor']).optional(), dark: z.boolean().optional(),
  title: z.string().max(200).optional(),
  language: z.enum(['zh', 'en']), captions: z.boolean(), speed: z.number().min(0.5).max(2),
  motion: z.enum(['full', 'reduced']), countdown: z.union([z.literal(0), z.literal(15), z.literal(30), z.literal(60)]),
  position: z.strictObject({ scene: z.string().max(40), beat: z.string().max(40), fraction: z.number().min(0).max(1),
    round: turn, resume: z.enum(['play', 'follow', 'question']).optional() }).optional(),
})

/** The plan is visible before the first beat, but never becomes a committed scene by itself. */
export const overviewPreview = z.strictObject({ callId, title: z.string().min(1).max(120), before: z.string().min(1).max(300),
  after: z.string().min(1).max(300), plan: z.array(z.string().min(1).max(120)).min(1).max(50) })
export type OverviewPreview = z.infer<typeof overviewPreview>

/** `lecture` frames: one baseline per stream generation, then deltas. */
const lectureFrame = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('baseline'),
    material: codeMaterialSchema.optional(),
    preview: overviewPreview.optional(),
    calls: z.array(feedCall).max(2000),
    legacy: z.array(legacyCall).max(2000),
    live: z.array(liveBeat).max(24),
    /** The model is writing a `board_lecture` call right now. */
    writing: z.boolean(),
    speaker,
    screen: screenState.optional(),
  }),
  z.strictObject({ type: z.literal('screen'), screen: screenState }),
  z.strictObject({ type: z.literal('material'), material: codeMaterialSchema }),
  z.strictObject({ type: z.literal('preview'), preview: overviewPreview }),
  z.strictObject({ type: z.literal('speaker'), speaker }),
  z.strictObject({ type: z.literal('commit'), call: feedCall }),
  z.strictObject({ type: z.literal('live'), beat: liveBeat }),
  z.strictObject({ type: z.literal('abort'), callId }),
  /** A streamed beat failed validation: playback waits for the corrected call. */
  z.strictObject({ type: z.literal('held'), callId, reason: z.string().max(1000) }),
  z.strictObject({ type: z.literal('writing'), active: z.boolean() }),
  z.strictObject({ type: z.literal('capture'), job: captureJob }),
])

/** PNG frames as base64; four 1280×720 frames stay well under 8 MiB. */
const png = z.string().min(1).max(4 * Math.ceil(2 * 1024 * 1024 / 3)).base64()

/** Speech of one narration: the Host speaks only text that a beat of this Topic's lecture says. */
const speakInput = z.strictObject({ topicId: sessionId, text: z.string().min(1).max(400), voice: z.string().min(1).max(100).optional() })

const speakFrame = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('format'), encoding: z.literal('pcm-s16le'), sampleRate: z.int().min(8000).max(96_000) }),
  /** About 200 ms of mono PCM. */
  z.strictObject({ type: z.literal('audio'), data: z.string().max(256 * 1024).base64() }),
  z.strictObject({ type: z.literal('failed'), code: z.string().max(60), message: z.string().max(500) }),
])

const speechInfo = z.discriminatedUnion('available', [
  z.strictObject({ available: z.literal(true), provider: z.string().max(200), location: z.enum(['host-local', 'cloud']), voices: z.array(z.string().max(100)).max(200) }),
  z.strictObject({ available: z.literal(false), reason: z.enum(['no-service', 'no-provider', 'sign-in-required', 'failed']) }),
])

export const BOARD_SCHEMAS = {
  BoardTopicInput: z.strictObject({ topicId: sessionId }),
  BoardScreenInput: z.strictObject({ topicId: sessionId, options: screenOptions.nullable() }),
  BoardScreenResult: z.strictObject({ url: z.string().regex(/^http:\/\/127\.0\.0\.1:\d{1,5}\/#[-\w]{43}$/u).nullable() }),
  BoardLectureFrame: lectureFrame,
  BoardCaptureReply: z.strictObject({
    topicId: sessionId,
    jobId: z.uuid(),
    frames: z.array(z.strictObject({ at: z.number().nonnegative(), png })).max(4),
    /** Why no frames were rendered, when `frames` is empty. */
    failure: z.string().max(500).optional(),
  }),
  BoardCaptureResult: z.strictObject({ ok: z.boolean() }),
  BoardSpeakInput: speakInput,
  BoardSpeakFrame: speakFrame,
  BoardEmpty: z.strictObject({}),
  BoardSpeechInfo: speechInfo,
} as const

export const BOARD_METHODS = {
  lecture: { mode: 'stream', input: 'BoardTopicInput', result: 'BoardLectureFrame' },
  boardScreen: { mode: 'unary', input: 'BoardScreenInput', result: 'BoardScreenResult' },
  claimVoice: { mode: 'unary', input: 'BoardTopicInput', result: 'BoardCaptureResult' },
  captureReply: { mode: 'unary', input: 'BoardCaptureReply', result: 'BoardCaptureResult' },
  speak: { mode: 'stream', input: 'BoardSpeakInput', result: 'BoardSpeakFrame' },
  speechInfo: { mode: 'unary', input: 'BoardEmpty', result: 'BoardSpeechInfo' },
} as const satisfies Record<string, MethodSpec>

export type LectureFrame = z.infer<typeof lectureFrame>
export type Speaker = z.infer<typeof speaker>
export type ScreenState = z.infer<typeof screenState>
export type ScreenOptions = z.infer<typeof screenOptions>
export type BoardScreenInput = z.infer<typeof BOARD_SCHEMAS.BoardScreenInput>
export type ScreenEnd = 'closed' | 'released' | 'replaced'
export type WireFeedCall = z.infer<typeof feedCall>
export type WireLiveBeat = z.infer<typeof liveBeat>
export type CaptureJob = z.infer<typeof captureJob>
export type CaptureReplyInput = z.infer<typeof BOARD_SCHEMAS.BoardCaptureReply>
export type SpeakInput = z.infer<typeof speakInput>
export type SpeakFrame = z.infer<typeof speakFrame>
export type SpeechInfo = z.infer<typeof speechInfo>

/** Tab kind of a Topic's board. */
export const BOARD_TAB_KIND = 'citeciter-board'

const BOARD_PREFIX = 'dsh-resource://citeciter/board/'

/** Glob the board tab type registers for its addresses. */
export const BOARD_ADDRESS_PATTERN = `${BOARD_PREFIX}**`

/**
 * Address of a Topic's board tab.
 * @param topicId - the Topic Session id.
 * @returns `dsh-resource://citeciter/board/<encoded id>`.
 */
export function boardAddress(topicId: string): string {
  return `${BOARD_PREFIX}${encodeURIComponent(topicId)}`
}

/**
 * Read the Topic id of a board address.
 * @param address - any resource address.
 * @returns the Topic id, or `undefined` when the address names no board.
 */
export function parseBoardAddress(address: string): string | undefined {
  if (!address.startsWith(BOARD_PREFIX)) return undefined
  const encoded = address.slice(BOARD_PREFIX.length)
  if (encoded === '' || /[/?#]/u.test(encoded)) return undefined
  let decoded: string
  try {
    decoded = decodeURIComponent(encoded)
  } catch (_malformedEscape: unknown) {
    return undefined
  }
  return sessionId.safeParse(decoded).success ? decoded : undefined
}

/** Names of the board's model tools. */
export const BOARD_TOOLS = { lecture: 'board_lecture', inspect: 'board_inspect' } as const

/** Tool names of the earlier Citer board (v4), kept readable in old Topics. */
export const LEGACY_BOARD_TOOLS: readonly string[] = ['blackboard_apply', 'blackboard_animate', 'blackboard_view']
