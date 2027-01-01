/** Pure client logic: settings and preset parsing, reply text lookup, Topic list presentation. No DOM, no Cordis. */
import type { TopicSummary } from '../shared/protocol.ts'
import { withoutFollowUps } from './follow-ups.ts'

/** Read-only subset of DSH's shared composer model directory, when available. */
export interface ModelDirectorySnapshot {
  current: { provider: string; model: string } | null
  groups: readonly { id: string; name: string; models: readonly { id: string; name: string }[] }[]
}

/** Prefer a known model name. Disambiguate the same model on different providers without fetching a catalog. */
export function modelLabel(model: { provider: string; model: string }, groups?: ModelDirectorySnapshot['groups']): string {
  const group = groups?.find(entry => entry.id === model.provider)
  const name = group?.models.find(entry => entry.id === model.model)?.name
  if (!name || !group) return `${model.provider}/${model.model}`
  const ambiguous = groups?.some(entry => entry.id !== model.provider && entry.models.some(other => other.name === name || other.id === model.model))
  return ambiguous ? `${name} (${group.name || group.id})` : name
}

/** How a selection preset delivers: `draft` fills the Topic composer, `send` runs the model at once (product rule 1). */
export type PresetDelivery = 'draft' | 'send'

/** One selection action of the Ask Citer menu. */
export interface CiterPreset {
  readonly id: string
  readonly label: string
  readonly prompt: string
  readonly delivery: PresetDelivery
}

const PRESET_ID = /^[a-z][a-z0-9-]{0,63}$/u
const MAX_PRESETS = 12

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

type TextBlock = { readonly kind: string; readonly text?: unknown }

function textOf(blocks: unknown): string | undefined {
  if (!Array.isArray(blocks)) return undefined
  const text = withoutFollowUps((blocks as readonly TextBlock[])
    .flatMap(block => block.kind === 'text' && typeof block.text === 'string' ? [block.text] : [])
    .join(''))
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

/** Keep the origin in the actual Markdown quote, not just a chip the model cannot see. */
export function attributedQuote(title: string, text: string, time: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  const date = `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())} ${pad(time.getHours())}:${pad(time.getMinutes())}`
  return `Citer · ${title.trim().replace(/\s+/gu, ' ')} · ${date}\n${text}`
}

/** A pre-message-id quote can still reach the source action by its committed event sequence. */
export function messageAt(nodes: Iterable<unknown>, seq: number): string | undefined {
  for (const node of nodes) {
    type Message = { seq?: number; messageId?: string }
    const entry = node as { anchorSeq?: number; data?: Message & { closing?: { finalNode?: Message }; finalNode?: Message } }
    const data = entry.data
    const final = data?.closing?.finalNode ?? data?.finalNode
    if (final?.seq === seq) return final.messageId
    if (data?.messageId !== undefined && (data.seq ?? entry.anchorSeq) === seq) return data.messageId
  }
  return undefined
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
