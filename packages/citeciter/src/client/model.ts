/** Pure client logic: settings and preset parsing, reply text lookup, Topic list presentation. No DOM, no Cordis. */
import type { TopicSummary } from '../shared/protocol.ts'

/** How a selection preset delivers: `draft` fills the Topic composer, `send` runs the model at once (product rule 1). */
export type PresetDelivery = 'draft' | 'send'

/** One selection action of the Ask Citer menu. */
export interface CiterPreset {
  readonly id: string
  readonly label: string
  readonly prompt: string
  readonly delivery: PresetDelivery
}

/** Citer's Host settings as the settings page edits them. Field names are the Host Config fields. */
export interface CiterSettings {
  /** Model of new Topics; empty means the model selected in the source composer. */
  readonly topicModel: string
  readonly topicPermission: 'read-only' | 'inherit'
  /** Selection presets; `undefined` until the user saves a list, which leaves the localized defaults in force. */
  readonly presets: readonly CiterPreset[] | undefined
  readonly boardAutoOpen: boolean
  readonly boardCaptions: boolean
  readonly boardVoice: boolean
  readonly boardSpeed: number
  readonly boardMotion: 'full' | 'reduced'
  readonly teacherMarkers: boolean
  readonly residencyGraceMs: number
}

/** Values in force when the Host stores nothing. */
export const DEFAULT_SETTINGS: CiterSettings = Object.freeze({
  topicModel: '',
  topicPermission: 'read-only',
  presets: undefined,
  boardAutoOpen: true,
  boardCaptions: true,
  boardVoice: false,
  boardSpeed: 1,
  boardMotion: 'full',
  teacherMarkers: false,
  residencyGraceMs: 0,
})

/** Playback speeds the settings page offers. */
export const BOARD_SPEEDS: readonly number[] = [0.75, 1, 1.25, 1.5]

const PRESET_ID = /^[a-z][a-z0-9-]{0,63}$/u
const MAX_PRESETS = 12

function field<T>(source: Record<string, unknown>, key: string, accept: (value: unknown) => value is T, fallback: T): T {
  const value = source[key]
  return accept(value) ? value : fallback
}

const isString = (value: unknown): value is string => typeof value === 'string'
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean'
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * Read one preset, field by field.
 * @param value - a stored array element.
 * @returns the preset, or `undefined` when it lacks a valid id or label.
 */
export function readPreset(value: unknown): CiterPreset | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const record = value as Record<string, unknown>
  const id = record.id
  const label = record.label
  if (typeof id !== 'string' || !PRESET_ID.test(id) || typeof label !== 'string' || label.trim() === '') return undefined
  const prompt = typeof record.prompt === 'string' ? record.prompt : ''
  const delivery: PresetDelivery = record.delivery === 'send' ? 'send' : 'draft'
  return { id, label: label.trim().slice(0, 40), prompt: prompt.slice(0, 2000), delivery }
}

/**
 * Read a stored preset list. Invalid rows and repeated ids are dropped; the list is capped. An empty list counts as
 * unset, because the Host schema resolves a missing list to `[]` and an Ask menu without presets is never intended.
 * @param value - stored field value.
 * @returns presets, or `undefined` when nothing usable is stored.
 */
export function readPresets(value: unknown): readonly CiterPreset[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined
  const seen = new Set<string>()
  const presets: CiterPreset[] = []
  for (const item of value) {
    const preset = readPreset(item)
    if (preset === undefined || seen.has(preset.id)) continue
    seen.add(preset.id)
    presets.push(preset)
    if (presets.length === MAX_PRESETS) break
  }
  return presets.length === 0 ? undefined : presets
}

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
    presets: readPresets(source.presets),
    boardAutoOpen: field(source, 'boardAutoOpen', isBoolean, DEFAULT_SETTINGS.boardAutoOpen),
    boardCaptions: field(source, 'boardCaptions', isBoolean, DEFAULT_SETTINGS.boardCaptions),
    boardVoice: field(source, 'boardVoice', isBoolean, DEFAULT_SETTINGS.boardVoice),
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

type TextBlock = { readonly kind: string; readonly text?: unknown }

function textOf(blocks: unknown): string | undefined {
  if (!Array.isArray(blocks)) return undefined
  const text = (blocks as readonly TextBlock[])
    .flatMap(block => block.kind === 'text' && typeof block.text === 'string' ? [block.text] : [])
    .join('')
  return text.trim() === '' ? undefined : text
}

/**
 * The visible prose of one finalized assistant reply in the Chat node store, found by its durable message id: a
 * turn's closing reply (`turn-tail`) or an assistant row whose final node carries the id.
 * @param nodes - materialized Chat nodes (`useChat(s => s.nodes).values()`).
 * @param messageId - durable assistant message id from `conversation.chat.assistant-actions`.
 * @returns the reply text, or `undefined` when no loaded node carries the message.
 */
export function replyText(nodes: Iterable<unknown>, messageId: string): string | undefined {
  for (const node of nodes) {
    if (typeof node !== 'object' || node === null) continue
    const data = (node as { readonly data?: unknown }).data
    if (typeof data !== 'object' || data === null) continue
    const record = data as { readonly closing?: unknown; readonly finalNode?: unknown; readonly blocks?: unknown }
    const closing = record.closing as { readonly finalNode?: { readonly messageId?: unknown }; readonly blocks?: unknown } | null | undefined
    if (closing?.finalNode?.messageId === messageId) {
      const text = textOf(closing.blocks)
      if (text !== undefined) return text
    }
    const final = record.finalNode as { readonly messageId?: unknown; readonly blocks?: unknown } | undefined
    if (final?.messageId === messageId) {
      const text = textOf(final.blocks) ?? textOf(record.blocks)
      if (text !== undefined) return text
    }
  }
  return undefined
}

/** A coarse age for list rows, as a dictionary key and its count. */
export interface RelativeAge {
  readonly key: 'time.now' | 'time.minutes' | 'time.hours' | 'time.days'
  readonly count: number
}

/**
 * Coarse age of a timestamp. Rows compute it when they render; nothing ticks.
 * @param now - current epoch milliseconds.
 * @param then - epoch milliseconds of the event.
 * @returns the age bucket.
 */
export function relativeAge(now: number, then: number): RelativeAge {
  const minutes = Math.max(0, Math.floor((now - then) / 60_000))
  if (minutes < 1) return { key: 'time.now', count: 0 }
  if (minutes < 60) return { key: 'time.minutes', count: minutes }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return { key: 'time.hours', count: hours }
  return { key: 'time.days', count: Math.floor(hours / 24) }
}

/** Session panel status of one Topic. */
export type TopicActivityStatus = 'running' | 'attention' | 'done'

/**
 * Session panel status of a Topic: running work first, then a pending question or approval, else settled.
 * @param topic - catalog row.
 * @returns the activity status.
 */
export function topicStatus(topic: Pick<TopicSummary, 'running' | 'attention'>): TopicActivityStatus {
  if (topic.attention) return 'attention'
  return topic.running ? 'running' : 'done'
}

/**
 * Whether a Session is a Citer Topic: Topic tabs retain their Session under the `citeciter` source.
 * @param summary - the Session list row.
 * @returns true inside a Topic tab.
 */
export function isTopicSession(summary: { readonly retainedBy: Readonly<Partial<Record<string, number>>> } | undefined): boolean {
  return (summary?.retainedBy.citeciter ?? 0) > 0
}

/** The Ask target of one selection, as `prepare` takes it. */
export type AskTarget = 'active' | 'new' | { readonly topicId: string }

/**
 * Where a selection in a Session goes: inside a Topic it stays in that Topic, elsewhere it goes to the source's
 * active Topic (product rule 7) or a new one.
 * @param session - the Session holding the selection: its id, whether it is a Topic, and its source.
 * @param fresh - the user chose "Ask in new Topic".
 * @returns the source id and the `prepare` target, or `undefined` when the Session cannot ask Citer.
 */
export function askRoute(session: { readonly sessionId: string; readonly topic: boolean; readonly parentId: string | undefined }, fresh: boolean):
  { readonly sourceId: string; readonly target: AskTarget } | undefined {
  if (!session.topic) return { sourceId: session.sessionId, target: fresh ? 'new' : 'active' }
  if (session.parentId === undefined) return undefined
  return { sourceId: session.parentId, target: fresh ? 'new' : { topicId: session.sessionId } }
}
