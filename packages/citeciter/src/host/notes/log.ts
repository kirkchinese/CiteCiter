import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { NOTE_BYTES } from '../../shared/notes.ts'
import { pointsOf } from '../../shared/profile-points.ts'
import type { ReaderCitation } from '../../shared/reader.ts'
import { messageText, sourceMessageOf, spanHash } from '../evidence.ts'
import type { TopicLogFold } from '../feature.ts'
import type { Note, NoteMessage, NoteScene } from './markdown.ts'

interface Conversation {
  messages: (NoteMessage & { messageId: string })[]
  answers: string[]
  bytes: number
  truncated: boolean
}

/** Fold alongside the board. No tool arguments, reasoning or notice bodies are retained as conversation text. */
export class NoteLog implements TopicLogFold {
  readonly #topics = new Map<string, Conversation>()

  restored(topicId: string, events: readonly SessionEvent[]) {
    this.#topics.set(topicId, { messages: [], answers: [], bytes: 0, truncated: false })
    for (const event of events) this.appended(topicId, event)
  }

  released(topicId: string) { this.#topics.delete(topicId) }

  appended(topicId: string, event: SessionEvent) {
    const state = this.#topics.get(topicId)
    if (!state || state.truncated) return
    if (event.type === 'user/message' && event.data.source.kind === 'citeciter-answers') {
      const text = messageText(event.data.content)
      state.bytes += Buffer.byteLength(text)
      if (state.bytes > NOTE_BYTES) state.truncated = true
      else state.answers.push(text)
      return
    }
    if (event.type === 'assistant/message' && event.data.message.content.some(block => block.type === 'tool-call')) return
    const message = sourceMessageOf(event)
    if (!message || !message.text.trim()) return
    state.bytes += Buffer.byteLength(message.text) + 2
    if (state.bytes > NOTE_BYTES) state.truncated = true
    if (state.messages.length >= 10000) { state.truncated = true; return }
    state.messages.push({ role: message.role, text: message.text.slice(0, NOTE_BYTES), messageId: message.messageId })
  }

  async read(topicId: string, scenes: readonly NoteScene[], pending: string, language: Note['language'],
    lookup: (messageId: string) => Promise<ReaderCitation[]>, signal: AbortSignal) {
    const state = this.#topics.get(topicId)
    if (!state) throw new Error('Topic is no longer resident')
    const { truncated } = state
    const messages: NoteMessage[] = []
    const answers = learnerAnswers(scenes, [...state.answers, pending])
    for (const message of state.messages.slice()) {
      signal.throwIfAborted()
      if (message.role !== 'assistant' || !/\[cite:|\]\(https:\/\/cite\.invalid\//u.test(message.text)) { messages.push(message); continue }
      const citations = new Map<string, string>()
      for (const { title, citationId, anchor } of await lookup(message.messageId)) {
        const places = anchor.parts.map(part => part.kind === 'page' ? language === 'zh' ? `第 ${part.page} 页` : `p. ${part.page}` : `L${part.line ?? 1}`)
        citations.set(citationId, `${title.replace(/\s+/gu, ' ')} · ${[...new Set(places)].join(', ')}`)
      }
      messages.push({ ...message, citations })
    }
    return { messages, answers, truncated }
  }
}

/** Recover both acknowledged and pending answers. The profile stores only the first 240 characters per field. */
function learnerAnswers(scenes: readonly NoteScene[], bodies: string[]) {
  const responses = new Map<string, { answer: string; correct?: boolean }>()
  const questions = new Map<string, { key: string; question: string; scene: string; beat: string }[]>()
  for (const scene of scenes) for (const beat of scene.beats) {
    if (typeof beat.spec.then !== 'object') continue
    const question = beat.spec.then.check.ask
    const text = question.trim().replace(/\s+/gu, ' ')
    const brief = text.length <= 240 ? text : text.slice(0, 239).replace(/[\uD800-\uDBFF]$/u, '') + '…'
    const entries = questions.get(brief) ?? []
    entries.push({ key: `${scene.id}/${beat.id}`, question, scene: scene.id, beat: beat.id })
    questions.set(brief, entries)
  }
  for (const body of bodies) for (const point of pointsOf(body)) {
    // An arrow may also be part of a question about a transition or a mapping.
    let split = point.text.indexOf(' → ')
    while (split >= 0 && split <= 240 && !questions.has(point.text.slice(0, split))) split = point.text.indexOf(' → ', split + 3)
    if (split < 0 || split > 240) continue
    const choices = questions.get(point.text.slice(0, split))!
    const result = / \((correct|incorrect)\)$/u.exec(point.text)
    const answer = point.text.slice(split + 3, result?.index)
    const selected = choices.length === 1 ? choices[0] : choices.find(({ scene, beat, question }) => spanHash(JSON.stringify([scene, beat, question, answer])) === point.id)
    if (!selected) continue
    responses.set(selected.key, { answer, ...(result && { correct: result[1] === 'correct' }) })
  }
  return responses
}
