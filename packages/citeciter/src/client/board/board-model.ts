/** Pure board view logic for the lazy board chunks: the lecture card's view model and time labels. No DOM, no Cordis. */

/** Rough width in ems of text without formulas: a Chinese, Japanese or Korean character is as wide as the font is high. */
const ems = (text: string): number => [...text].reduce((sum, c) => sum + (c > '\u2e7f' ? 1 : 0.55), 0)

/** Whether answers to choose from are sentences, which read better in equal columns than each at its own width. */
export function longChoices(choices: readonly string[]): boolean {
  return choices.some(choice => ems(choice) > 28)
}

/** How long an explanation stays on, in milliseconds: at least five seconds, longer when there is more to read. */
export function readingTime(text: string): number {
  return Math.max(5000, 1500 + Math.round(ems(text) * 180))
}

/** One set of choices for the DSH transport, its settings and the isolated second-screen transport. */
export const BOARD_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const

/** The engine's implicit title also occurs in old pinned lectures. It is not a teacher-authored title. */
export function sceneTitle(raw: string | undefined): string | undefined {
  const title = raw?.trim()
  return title && title !== 'Lecture' ? title : undefined
}

/** Use the same localized names in the outline and moment quotes. Only unnamed scenes share a counter. */
export function sceneNames(scenes: readonly { readonly title?: string | undefined }[], fallback: string): string[] {
  const titles = scenes.map(scene => sceneTitle(scene.title))
  const numbered = titles.filter(title => title === undefined).length > 1
  let number = 0
  return titles.map(title => title ?? (numbered ? `${fallback} ${++number}` : fallback))
}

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
  const title = record(args?.['scene'] ?? args?.['part'])?.['title']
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
  const total = Math.max(typeof meta?.['total'] === 'number' ? meta['total'] : args.total, accepted)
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
