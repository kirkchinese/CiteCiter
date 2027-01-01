/**
 * Host adaptation: DSH's optional read-aloud inside Topics. The bundle's controller finds the message through
 * `sessionPersistence`, which at the host root cannot see a Topic's log, so every reading under a Topic's answer ends
 * with 朗读中断. Citer runs a second instance of that same controller in its persistence domain (`../plugin-mirror.ts`);
 * its own `plan` and `synthesize` then read a live Topic after flushing it, or a stored one, with the host row's pacing.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { ReadAloudFrame, ReadAloudPlan, ReadAloudSegment, ReadAloudTarget } from '../../shared/read-aloud.ts'
import { mirrorPlugin } from '../plugin-mirror.ts'

/** Host package of the bundle's controller. */
export const READ_ALOUD_PACKAGE = '@deepseek-ai/dsh-read-aloud'

/** The two methods of the controller a Topic uses; the same in DSH 0.3 and 0.4. */
interface ControllerView {
  plan(target: ReadAloudTarget, signal: AbortSignal): Promise<ReadAloudPlan>
  synthesize(request: ReadAloudSegment, signal: AbortSignal): AsyncIterable<ReadAloudFrame>
}

/** Reading a Topic's answers through Citer's instance of the host's controller. */
export interface TopicReadAloud {
  /** Whether Citer's instance is running, because the host's read-aloud row is active. */
  readonly running: boolean
  /** The controller's own `plan`; its failures keep their `readAloud/*` codes. */
  plan(target: ReadAloudTarget, signal: AbortSignal): Promise<ReadAloudPlan>
  /** The controller's own `synthesize`; it checks the range and voice against the plan itself. */
  synthesize(request: ReadAloudSegment, signal: AbortSignal): AsyncIterable<ReadAloudFrame>
}

/**
 * Follow the host's read-aloud row and keep Citer's instance in step with it.
 * @param ctx - context inside Citer's persistence domain; Citer's instance is released with it.
 * @returns the Topic-side reading.
 */
export function mountReadAloud(ctx: Context): TopicReadAloud {
  const mirror = mirrorPlugin(ctx, READ_ALOUD_PACKAGE, 'readAloud')
  const controller = async (signal: AbortSignal): Promise<ControllerView> => {
    signal.throwIfAborted()
    await mirror.sync()
    signal.throwIfAborted()
    const found = mirror.service() as Partial<ControllerView> | undefined
    if (typeof found?.plan !== 'function' || typeof found.synthesize !== 'function') throw new Error('Read aloud is not available')
    return found as ControllerView
  }
  return {
    get running() { return mirror.running },
    plan: async (target, signal) => (await controller(signal)).plan(target, signal),
    async *synthesize(request, signal) { yield* (await controller(signal)).synthesize(request, signal) },
  }
}
