import { CHANGES_CONFIRM, CHANGES_LIMIT, preselect, type ChangedFile, type CodeChanges, type ExplainInput, type ExplainResult } from '../../shared/code.ts'
import type { TopicSummary } from '../../shared/protocol.ts'
import { modelLabel, type ModelDirectorySnapshot } from '../model.ts'

export type ChangeSummary = Extract<CodeChanges, { state: 'ready' }>

/** A new Topic uses the configured model first, then the source composer's projected next model. */
export function recipient(setting: unknown, selection: unknown, directory?: ModelDirectorySnapshot): string | undefined {
  const configured = typeof setting === 'string' ? setting.trim() : ''
  const slash = configured.indexOf('/')
  if (slash > 0 && slash < configured.length - 1) {
    return modelLabel({ provider: configured.slice(0, slash).trim(), model: configured.slice(slash + 1).trim() }, directory?.groups)
  }
  const next = directory?.current ?? (selection as { next?: { provider: string; model: string } } | null)?.next
  return next?.provider && next.model ? modelLabel(next, directory?.groups) : undefined
}

/** A generated file can be included explicitly. Other omissions are enforced by the Host. */
export function selectable(file: ChangedFile): boolean {
  return file.omitted === undefined || file.omitted === 'generated'
}

export function initialSelection(summary: ChangeSummary): number[] {
  return preselect(summary.files)
}

/** Reasons a listed file cannot be ticked, by how often they occur, so that the picker names only these. */
export type Blocked = Exclude<NonNullable<ChangedFile['omitted']>, 'generated' | 'unselected' | 'limit'>
export function blockedReasons(files: readonly ChangedFile[]): [Blocked, number][] {
  const counts = new Map<Blocked, number>()
  for (const file of files) if (!selectable(file)) counts.set(file.omitted as Blocked, (counts.get(file.omitted as Blocked) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])
}

/** Changed lines of the ticked files, and whether they still make one lecture (a single file always does). */
export function load(files: readonly ChangedFile[], selected: ReadonlySet<number>): { lines: number; over: boolean } {
  const ticked = files.filter(file => selected.has(file.index))
  const lines = ticked.reduce((sum, file) => sum + file.added + file.deleted, 0)
  return { lines, over: ticked.length > 1 && (ticked.length > CHANGES_LIMIT.files || lines > CHANGES_LIMIT.lines) }
}

/** A live comparison and a rebuilt one may use different indexes. Never transfer a tick by position. */
export function selectedPaths(summary: ChangeSummary | undefined, indexes: number[] | undefined): Set<string> {
  const selected = new Set(indexes)
  return new Set(summary?.files.filter(file => selected.has(file.index)).map(file => file.path))
}

/** Use the full summary, not just the visible files or the preselected subset, to decide when to confirm. */
export function needsPicker(summary: ChangeSummary): boolean {
  return summary.total >= CHANGES_CONFIRM.files || summary.added + summary.deleted >= CHANGES_CONFIRM.lines
    || !summary.files.some(file => file.omitted === undefined)
}

/** A re-lecture supersedes the old link. An unfinished deletion must never be reopened. */
export function previousLecture(rows: readonly TopicSummary[], seq: number): TopicSummary | undefined {
  let latest: TopicSummary | undefined
  for (const row of rows) {
    if (row.deletionPending || row.code?.kind !== 'turn' || row.code.seq !== seq) continue
    if (latest === undefined || row.createdAt > latest.createdAt) latest = row
  }
  return latest
}

/** Keep a lost acknowledgement across remounts. Only an explicit retry replays the *identical* request. */
export async function explainOnce(uncertain: Map<string, ExplainInput>, key: string,
  explain: (input: ExplainInput) => Promise<ExplainResult>, input: ExplainInput): Promise<ExplainResult> {
  uncertain.set(key, input)
  const result = await explain(input)
  if (uncertain.get(key) === input) uncertain.delete(key)
  return result
}
