import { readPresets, type CiterPreset } from '../model.ts'
import { readEntries, type EntryFlags } from '../entries.ts'
import { validNotesFolder } from '../../shared/notes.ts'

/** Citer's Host settings as the settings page edits them. Field names are the Host Config fields. */
export interface CiterSettings {
  /** Model of new Topics; empty means the model selected in the source composer. */
  readonly topicModel: string
  readonly topicPermission: 'read-only' | 'inherit'
  readonly followUps: boolean
  readonly questions: 'focus' | 'often' | 'few' | 'none'
  readonly lectureLength: 'normal' | 'short' | 'long'
  readonly askTarget: 'recent' | 'new'
  readonly boardPlacement: 'auto' | 'float'
  readonly codeView: 'board' | 'editor'
  readonly entries: EntryFlags
  readonly profileUpdates: boolean
  readonly profileMemory: boolean
  readonly obsidianVault: string
  readonly notesEnabled: boolean
  readonly notesFolder: string
  readonly workspaceChanges: 'off' | 'files' | 'diffs'
  /** Selection presets; `undefined` until the user saves a list, which leaves the localized defaults in force. */
  readonly presets: readonly CiterPreset[] | undefined
  readonly boardAutoOpen: boolean
  readonly boardCaptions: boolean
  readonly boardVoice: boolean
  readonly boardCheckTimeout: 0 | 15 | 30 | 60
  readonly boardSpeed: number
  readonly boardMotion: 'full' | 'reduced'
  readonly teacherMarkers: boolean
  readonly residencyGraceMs: number
}

/** Values in force when the Host stores nothing. */
export const DEFAULT_SETTINGS: CiterSettings = Object.freeze({
  topicModel: '',
  topicPermission: 'read-only',
  followUps: false,
  questions: 'focus',
  lectureLength: 'normal',
  askTarget: 'recent',
  boardPlacement: 'auto',
  codeView: 'board',
  entries: readEntries(undefined),
  profileUpdates: true,
  profileMemory: false,
  obsidianVault: '',
  notesEnabled: false,
  notesFolder: 'Citer',
  workspaceChanges: 'files',
  presets: undefined,
  boardAutoOpen: true,
  boardCaptions: true,
  boardVoice: false,
  boardCheckTimeout: 30,
  boardSpeed: 1,
  boardMotion: 'full',
  teacherMarkers: false,
  residencyGraceMs: 0,
})

export { BOARD_SPEEDS } from '../board/board-model.ts'

export function retentionMs(seconds: string): number | undefined {
  if (!/^\d+(?:\.\d{1,3})?$/u.test(seconds.trim())) return undefined
  const ms = Math.round(Number(seconds) * 1000)
  return Number.isSafeInteger(ms) && ms <= 2_147_483_647 ? ms : undefined
}

/** Provider and model ids form the stored choice; model ids themselves may contain slashes. */
export function modelGroups(value: unknown): { name: string; options: { value: string; label: string }[] }[] {
  const groups = (value as { groups?: unknown } | null)?.groups
  if (!Array.isArray(groups)) return []
  return groups.flatMap(group => {
    if (typeof group?.id !== 'string' || !Array.isArray(group.models)) return []
    const options = group.models.flatMap((model: { name?: unknown; id?: unknown }) => typeof model?.id === 'string'
      ? [{ value: `${group.id}/${model.id}`, label: typeof model.name === 'string' ? model.name : model.id }] : [])
    return options.length ? [{ name: typeof group.name === 'string' ? group.name : group.id, options }] : []
  })
}

function field<T>(source: Record<string, unknown>, key: string, accept: (value: unknown) => value is T, fallback: T): T {
  const value = source[key]
  return accept(value) ? value : fallback
}

const isString = (value: unknown): value is string => typeof value === 'string'
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean'
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * Read the Host settings section field by field; anything missing or malformed takes its default.
 * @param value - the settings form value.
 * @returns complete settings.
 */
export function readSettings(value: unknown): CiterSettings {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return DEFAULT_SETTINGS
  const source = value as Record<string, unknown>
  const speed = field(source, 'boardSpeed', isFiniteNumber, DEFAULT_SETTINGS.boardSpeed)
  const grace = field(source, 'residencyGraceMs', isFiniteNumber, DEFAULT_SETTINGS.residencyGraceMs)
  return {
    topicModel: field(source, 'topicModel', isString, DEFAULT_SETTINGS.topicModel).trim(),
    topicPermission: source.topicPermission === 'inherit' ? 'inherit' : 'read-only',
    followUps: source.followUps === true,
    questions: source.questions === 'often' || source.questions === 'few' || source.questions === 'none' ? source.questions : 'focus',
    lectureLength: source.lectureLength === 'short' || source.lectureLength === 'long' ? source.lectureLength : 'normal',
    askTarget: source.askTarget === 'new' ? 'new' : 'recent',
    boardPlacement: source.boardPlacement === 'float' ? 'float' : 'auto',
    codeView: source.codeView === 'editor' ? 'editor' : 'board',
    entries: readEntries(source.entries),
    profileUpdates: source.profileUpdates !== false,
    profileMemory: source.profileMemory === true,
    obsidianVault: field(source, 'obsidianVault', isString, '').trim(),
    notesEnabled: source.notesEnabled === true,
    notesFolder: typeof source.notesFolder === 'string' && validNotesFolder(source.notesFolder) ? source.notesFolder : DEFAULT_SETTINGS.notesFolder,
    workspaceChanges: source.workspaceChanges === 'off' || source.workspaceChanges === 'diffs' ? source.workspaceChanges : 'files',
    presets: readPresets(source.presets),
    boardAutoOpen: field(source, 'boardAutoOpen', isBoolean, DEFAULT_SETTINGS.boardAutoOpen),
    boardCaptions: field(source, 'boardCaptions', isBoolean, DEFAULT_SETTINGS.boardCaptions),
    boardVoice: field(source, 'boardVoice', isBoolean, DEFAULT_SETTINGS.boardVoice),
    boardCheckTimeout: source.boardCheckTimeout === 0 || source.boardCheckTimeout === 15 || source.boardCheckTimeout === 60
      ? source.boardCheckTimeout : DEFAULT_SETTINGS.boardCheckTimeout,
    boardSpeed: speed >= 0.5 && speed <= 2 ? speed : DEFAULT_SETTINGS.boardSpeed,
    boardMotion: source.boardMotion === 'reduced' ? 'reduced' : 'full',
    teacherMarkers: field(source, 'teacherMarkers', isBoolean, DEFAULT_SETTINGS.teacherMarkers),
    residencyGraceMs: grace >= 0 ? Math.round(grace) : DEFAULT_SETTINGS.residencyGraceMs,
  }
}

/**
 * A fresh preset id that no listed preset uses.
 * @param presets - current list.
 * @returns `action-<n>`.
 */
export function nextPresetId(presets: readonly CiterPreset[]): string {
  const used = new Set(presets.map(preset => preset.id))
  let index = presets.length + 1
  while (used.has(`action-${String(index)}`)) index += 1
  return `action-${String(index)}`
}
