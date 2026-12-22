/** Pure board view logic for the lazy board chunks: the lecture card's view model and time labels. No DOM, no Cordis. */

/** What the lecture card shows for one `board_lecture` call. */
export interface LectureCardModel {
  readonly state: 'writing' | 'ok' | 'partial' | 'error' | 'stopped'
  /** Scene title when the call names or continues one. */
  readonly scene: string
  readonly accepted: number
  readonly total: number
  /** First line of the rejection, for errors. */
  readonly message: string
}

const record = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined

/**
 * Read the scene title and beat count from raw tool arguments, tolerating a truncated stream.
 * @param argsRaw - the call's argument text.
 * @returns the title (empty when absent) and the beat count when readable.
 */
function argsSummary(argsRaw: string): { scene: string; total: number } {
  let parsed: unknown
  try {
    parsed = JSON.parse(argsRaw)
  } catch (_partialArguments: unknown) {
    return { scene: '', total: 0 }
  }
  const args = record(parsed)
  const title = record(args?.['scene'])?.['title']
  const beats = args?.['beats']
  return { scene: typeof title === 'string' ? title.slice(0, 120) : '', total: Array.isArray(beats) ? beats.length : 0 }
}

/**
 * View model of a settled call from its durable result.
 * @param result - content text, error state and meta of the `tool/result`.
 * @param argsRaw - the call's argument text.
 * @returns the card model.
 */
export function lectureCardModel(result: { readonly text: string; readonly isError: boolean; readonly interrupted: boolean; readonly meta: unknown }, argsRaw: string): LectureCardModel {
  const args = argsSummary(argsRaw)
  const meta = record(result.meta)
  const title = meta?.['sceneTitle']
  const scene = typeof title === 'string' && title !== '' ? title.slice(0, 120) : args.scene
  if (result.interrupted) return { state: 'stopped', scene, accepted: 0, total: args.total, message: '' }
  if (result.isError) {
    const line = result.text.split('\n').find(part => part.trim() !== '') ?? ''
    return { state: 'error', scene, accepted: 0, total: args.total, message: line.slice(0, 200) }
  }
  const accepted = typeof meta?.['accepted'] === 'number' ? meta['accepted'] : args.total
  const total = Math.max(args.total, accepted)
  return { state: accepted < total ? 'partial' : 'ok', scene, accepted, total, message: '' }
}

/**
 * Clock label of a lecture time.
 * @param ms - milliseconds.
 * @returns `m:ss`.
 */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
