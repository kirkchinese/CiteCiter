/** Incremental catalog facts from committed Topic events, never from a prepared draft. */
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { TopicRecord } from './catalog.ts'
import { EVIDENCE_SOURCE, evidenceRecordsOf, messageText, quotesOf } from './evidence.ts'
import { tokenTotal } from '../shared/usage.ts'

/** Both normal and cancelled turns use the same Host projection that the native header reads. */
export function withTokenUsage(record: TopicRecord, projection: { values: object; error?: unknown }, unchangedTurns = false): TopicRecord {
  const tokens = projection.error == null ? tokenTotal((projection.values as { tokenUsage?: unknown }).tokenUsage) : undefined
  if (tokens === undefined && unchangedTurns) return record
  return tokens === record.tokens ? record : { ...record, tokens }
}

/** The model a resident Topic answers with, so a cold Topic is named with it; an incomplete selection changes nothing. */
export function withLastModel(record: TopicRecord, selection: { provider?: string | undefined; model?: string | undefined } | undefined): TopicRecord {
  const { provider, model } = selection ?? {}
  if (!provider || !model || provider.length > 200 || model.length > 200) return record
  return record.lastModel?.provider === provider && record.lastModel.model === model ? record : { ...record, lastModel: { provider, model } }
}

type Quote = NonNullable<TopicRecord['quote']>

/** A blank composer is not proof of the current route. Never silently reset an existing model or sandbox. */
export function sameTopicDefaults(expected: TopicRecord['model'], sandbox: string,
  actual: { provider?: string | undefined; model?: string | undefined; reasoningEffort?: string | undefined } | undefined,
  actualSandbox: string | undefined): boolean {
  return expected !== undefined && actual !== undefined && expected.provider === actual.provider && expected.model === actual.model
    && expected.reasoningEffort === actual.reasoningEffort && sandbox === actualSandbox
}

/** The first quoted message and its matching evidence notice can be separated by other user inputs. */
export class FirstQuote {
  #id: string | undefined
  #quote: Quote | undefined

  /** Consume only committed inputs. The quote is final once its own notice has been seen. */
  append(event: SessionEvent): Quote | undefined {
    if (event.type !== 'user/message') return undefined
    const { source } = event.data
    if (source.kind === 'user' && this.#quote === undefined) {
      const first = quotesOf(messageText(event.data.content))[0]
      if (first === undefined) return undefined
      this.#id = event.data.id
      this.#quote = { excerpt: first.trim().replace(/\s+/gu, ' ').slice(0, 200).replace(/[\uD800-\uDBFF]$/u, '') }
      return this.#quote
    }
    if (this.#quote === undefined || source.kind !== EVIDENCE_SOURCE || source.messageId !== this.#id) return undefined
    this.#id = undefined
    const location = evidenceRecordsOf(event)?.find(record => record?.quote === 0 && record.kind === 'chat')
    if (location === undefined) return undefined
    const { messageId, seq } = location
    return {
      ...this.#quote,
      ...typeof messageId === 'string' && messageId.length > 0 && messageId.length <= 200 ? { messageId } : {},
      ...typeof seq === 'number' && Number.isSafeInteger(seq) && seq >= 0 ? { seq } : {},
    }
  }
}

/** DSH already maintains the boundary projection. Never count a second time from the log. */
export function restoreCatalogFacts(record: TopicRecord, events: readonly SessionEvent[], boundary: {
  readonly lastTurn: number; readonly openTurnStartSeq: number | null
}): TopicRecord {
  const turns = Math.max(0, boundary.lastTurn - (boundary.openTurnStartSeq === null ? 0 : 1))
  if (record.turns === turns) return record
  let quote = record.quote
  // Only older v1 records need a one-time excerpt from their already materialized restore events.
  if (record.turns === undefined && !quote) {
    const first = new FirstQuote()
    for (const event of events) {
      quote = first.append(event) ?? quote
      if (quote?.seq !== undefined || quote?.messageId !== undefined) break
    }
  }
  return { ...record, turns, ...quote === undefined ? {} : { quote } }
}
