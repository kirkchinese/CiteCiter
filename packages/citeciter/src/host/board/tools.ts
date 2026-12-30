/**
 * The board's model tools. `board_lecture` runs the engine's incremental acceptance, so a bad beat rejects only itself
 * and the beats after it, exactly as the live tap played them; its pinned resolution becomes the result meta that every
 * replay uses. `board_inspect` reports layout at chosen moments and, for vision models with an open board, adds frames
 * the board renders.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import { parameterSchemaSpecToJsonSchema, type ParameterSchemaSpec, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import {
  BOARD_INSPECT_DESCRIPTION, BOARD_LECTURE_DESCRIPTION, boardInspectParameters, boardLectureParameters, inspect,
  parseInspectArgs, renderCallResult, sceneModel, timeScene, CODE_LECTURE_DESCRIPTION, codeLectureParameters,
} from '@citeciter/lecture-engine'
import { BOARD_TOOLS } from '../../shared/board.ts'
import { CODE_TOOL } from '../../shared/code.ts'
import type { TopicLecture } from './lecture.ts'

/** Canonical value of `board_lecture`: the result text and the resolution to pin. */
interface LectureValue {
  readonly text: string
  readonly meta: unknown
}

/** Canonical value of `board_inspect`: the report and any rendered frames. */
interface InspectValue {
  readonly text: string
  readonly images: readonly ImageAttachmentRef[]
}

/**
 * JSON Schema of an engine parameter schema. The engine writes its schemas in the DSH tool dialect, so the DSH
 * converter applies unchanged; the spread turns the converter's interface into the plain record a tool schema holds.
 * @param spec - `boardLectureParameters()` or `boardInspectParameters()`.
 * @returns the model-visible parameters.
 */
function jsonParameters(spec: object): ToolDefinition['parameters'] {
  return { ...parameterSchemaSpecToJsonSchema(spec as ParameterSchemaSpec) }
}

/** The JSON-string output both tools use; the value is parsed back by the renderers below. */
const stringSchema = { type: 'string' } as const

/**
 * Whether the Topic's current route accepts image input.
 * @param ctx - agent context (injects `llm` when available).
 * @param agent - the Topic agent.
 * @param signal - cancellation.
 * @returns true only when the model is known to accept images.
 */
async function acceptsImages(ctx: Context, agent: Agent, signal: AbortSignal): Promise<boolean> {
  const llm = ctx.get('llm')
  const route = agent.session.requestHeader()?.config
  const model = route?.model ?? agent.options.model
  const provider = route?.provider ?? agent.options.provider
  if (llm === undefined || model === undefined || provider === undefined) return false
  try {
    return (await llm.resolveModelInfo(provider, model, signal)).inputModalities?.includes('image') === true
  } catch (_lookupFailed: unknown) {
    return false
  }
}

/**
 * Frame size within the attachment limits, 16:9, at most 1280×720.
 * @param limits - the attachment service's image limits.
 * @returns the size, or `undefined` when no useful frame fits.
 */
function frameSize(limits: { readonly maxImagePixels: number; readonly maxImageDimension: number }): { width: number; height: number } | undefined {
  let width = Math.min(1280, limits.maxImageDimension)
  while (width >= 320 && width * Math.round(width * 9 / 16) > limits.maxImagePixels) width -= 80
  return width < 320 ? undefined : { width, height: Math.round(width * 9 / 16) }
}

/**
 * Register the board tools on one Topic agent.
 * @param agentCtx - the Topic agent's context.
 * @param topicId - the Topic; calls from any other session are refused.
 * @param lecture - the Topic's lecture while it is resident.
 */
export function registerBoardTools(agentCtx: Context, topicId: string, lecture: () => TopicLecture | undefined, code = false): void {
  const own = (agent: Agent | undefined): TopicLecture => {
    if (agent?.session.id !== topicId) throw new Error('the board tools run only in their own Citer Topic')
    const target = lecture()
    if (target === undefined) throw new Error('the board is not available right now; try again')
    return target
  }

  const lectureTool: ToolDefinition = {
    name: code ? CODE_TOOL : BOARD_TOOLS.lecture,
    description: code ? CODE_LECTURE_DESCRIPTION : BOARD_LECTURE_DESCRIPTION,
    parameters: jsonParameters(code ? codeLectureParameters() : boardLectureParameters()),
    host: 'independent',
    output: {
      schema: stringSchema,
      render: (_args, value): ContentBlock[] => [{ type: 'text', text: (JSON.parse(value as string) as LectureValue).text }],
      presentationMeta: (_args, value) => (JSON.parse(value as string) as { meta: never }).meta,
    },
    async execute(args, exec) {
      const outcome = await own(exec.agent).execute(exec.callId, args)
      const text = renderCallResult(outcome, code ? 'part' : 'scene')
      // Nothing accepted: an error result, so the call never enters the lecture and the model sees why.
      if (outcome.accepted === 0) throw new Error(text)
      // The meta is the engine's pinned resolution plus the scene title the transcript card shows.
      return JSON.stringify({ text, meta: { ...outcome.meta, sceneTitle: outcome.sceneTitle, ...(code ? { total: outcome.total } : {}) } } satisfies LectureValue)
    },
  }

  const inspectTool: ToolDefinition = {
    name: BOARD_TOOLS.inspect,
    description: BOARD_INSPECT_DESCRIPTION,
    parameters: jsonParameters(boardInspectParameters()),
    host: 'independent',
    output: {
      schema: stringSchema,
      render: (_args, value): ContentBlock[] => {
        const { text, images } = JSON.parse(value as string) as InspectValue
        return [{ type: 'text', text }, ...images.map((attachment): ContentBlock => ({ type: 'image', attachment }))]
      },
    },
    async execute(args, exec) {
      const target = own(exec.agent)
      const parsed = parseInspectArgs(args)
      if ('issue' in parsed) throw new Error(`${parsed.issue.path === '' ? 'arguments' : parsed.issue.path}: ${parsed.issue.message}`)
      const state = await target.state()
      const scene = state.scenes[state.scenes.length - 1]
      if (scene === undefined) return JSON.stringify({ text: 'The board is empty: no lecture yet.', images: [] } satisfies InspectValue)
      const timed = timeScene(sceneModel(scene))
      const report = inspect(timed, parsed.args.at ?? ['end'])
      if (parsed.args.images !== true) return JSON.stringify({ text: report.text, images: [] } satisfies InspectValue)
      const images: ImageAttachmentRef[] = []
      const note = await (async (): Promise<string | null> => {
        const attachments = agentCtx.get('attachments')
        if (attachments === undefined) return 'images are unavailable in this host'
        if (!await acceptsImages(agentCtx, exec.agent!, exec.signal)) return 'the current model does not accept images'
        if (!target.watched) return 'no board is open; the student has to open it'
        const size = frameSize(attachments.imageLimits)
        if (size === undefined) return 'the image limits are too small'
        if (!target.takeImageQuota()) return 'at most two image inspections per request'
        // Frames are addressed on the lecture's global clock: earlier scenes come first, at canonical timing.
        let offset = 0
        for (const earlier of state.scenes.slice(0, -1)) offset += timeScene(sceneModel(earlier)).duration
        // Moments carry the report's sample times (just before a beat's end), so frames match the text report.
        const reply = await target.capture(report.moments.map(moment => offset + moment.t), exec.signal, size)
        if (reply.frames.length === 0) return reply.failure ?? 'the board rendered nothing'
        const limits = attachments.imageLimits
        const files = reply.frames
          .map((frame, i) => ({ data: Buffer.from(frame.png, 'base64'), mediaType: 'image/png' as const, name: `board-${report.moments[i]?.address ?? i}.png` }))
          .filter(file => file.data.length <= Math.min(limits.maxImageBytes, limits.maxMessageImageBytes))
        exec.signal.throwIfAborted()
        images.push(...await attachments.saveImages(files))
        return images.length === 0 ? 'the frames exceed the image limits' : null
      })()
      const text = note === null ? `${report.text}\nFrames: ${report.moments.map(moment => moment.address).join(', ')}.` : `${report.text}\nNo images: ${note}.`
      return JSON.stringify({ text, images } satisfies InspectValue)
    },
  }

  agentCtx.tools.register(lectureTool)
  agentCtx.tools.register(inspectTool)
}
