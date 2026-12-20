import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { foldSessionTitle } from '@deepseek-ai/dsh-session-title'
import { latestTopicSubmission } from './topic-archive.ts'
import { BOARD_ANIMATE_TOOL, foldSourceReads, foldUsage, projectBoardFromLog, projectTranscript, topicMessages, type TopicLog } from './topic-log.ts'
import { toolCallRecord, toolResultRecord } from './tool-events.ts'
import type { CiteCiterResponse, TopicSnapshot } from './topic.ts'

type Update = Extract<CiteCiterResponse, { kind: 'topic-update' }>
interface Facts extends ReturnType<typeof foldSourceReads> {
  title: ReturnType<typeof foldSessionTitle>
  tokens: ReturnType<typeof foldUsage>
  submittedAt: number | null
  length: number
  last: TopicLog['events'][number] | undefined
  inherited: number
  tail: number
  approvalCalls: ReadonlySet<string>
  renderKeys: TopicLog['renderKeys']
  settled: number
  base: string | undefined
  revision: string
}
type Cursor = { facts: Facts, count: number, error: string | null }

function historyFacts(log: TopicLog, prior?: Facts): Facts {
  const start = prior?.length ?? log.inheritedEventCount
  const events = log.events.slice(start)
  // Unlike usage and title, the source cursor historically includes the inherited prefix.
  const source = foldSourceReads(prior === undefined ? log.events : events, prior)
  const end = events.findLastIndex(event => event.type === 'turn/end')
  // Only a reused id can invalidate an older approval verdict when a new call arrives.
  let approvals: Set<string> | undefined
  for (const event of events) {
    if ((event.type as string) !== 'approval/asked') continue
    const data: unknown = event.data
    if (typeof data !== 'object' || data === null || !('callId' in data) || typeof data.callId !== 'string') continue
    approvals ??= new Set(prior?.approvalCalls)
    approvals.add(data.callId)
  }
  return {
    ...source,
    title: foldSessionTitle(events) ?? prior?.title,
    tokens: foldUsage(events, prior?.tokens),
    submittedAt: latestTopicSubmission(events, 0) ?? prior?.submittedAt ?? null,
    length: log.events.length,
    last: log.events.at(-1),
    inherited: log.inheritedEventCount,
    tail: end < 0 ? prior?.tail ?? log.inheritedEventCount : start + end + 1,
    approvalCalls: approvals ?? prior?.approvalCalls ?? new Set(),
    renderKeys: log.renderKeys,
    settled: log.renderKeys?.size ?? 0,
    base: prior?.revision,
    revision: randomUUID(),
  }
}

/** Only DSH's same live Session can extend an accepted prefix. A late render alias can also change an older row. */
function extendsHistory(log: TopicLog, prior: Facts): boolean {
  if (log.inheritedEventCount !== prior.inherited || log.events.length <= prior.length
    || log.renderKeys !== prior.renderKeys || (prior.length > 0 && log.events[prior.length - 1] !== prior.last)) return false
  let settled = prior.settled
  if (log.renderKeys !== undefined && log.renderKeys.size !== settled) {
    for (let i = prior.length; i < log.events.length; i++) if (log.renderKeys.has(log.events[i]!.seq)) settled++
  }
  return settled === (log.renderKeys?.size ?? 0)
}

/** A turn can rewrite earlier calls. Replay just the unfinished turn, unless evidence can cross its boundary. */
function transcriptSplice(log: TopicLog, prior: Cursor, next: Facts): Update['splice'] {
  const { tail, length, revision } = prior.facts
  const appended = log.events.slice(length)
  // Ordinary streamed steps only append rows. Do not refold even a long open turn unless
  // the new events can settle a prior call, change a verdict or close the turn.
  const appendOnly = appended.every(event => event.type === 'assistant/message' || event.type === 'assistant/attempt'
    || event.type === 'step/start' || event.type === 'request/header' || event.type === 'request/context'
    || event.type === 'session/title' || event.type === 'agent/inbox/spliced'
    || (event.type === 'user/message' && event.data.source.kind !== 'user-question-reply'))
  const start = appendOnly ? length : tail
  const events = start === length ? appended : log.events.slice(start)
  const calls = new Map<string, string>()
  let boardChanged = false
  for (const [index, event] of events.entries()) {
    const type: string = event.type
    if (type === 'approval/asked' || type === 'approval/decided' || type === 'llm/retry' || type === 'llm/retry-started'
      || (event.type === 'user/message' && event.data.source.kind === 'user-question-reply')
      || (event.type === 'turn/end' && event.data.reason.kind === 'interrupted')) return undefined
    const call = toolCallRecord(event)
    if (call !== undefined) {
      if (prior.facts.approvalCalls.has(call.callId) || calls.has(call.callId)) return undefined
      calls.set(call.callId, call.name)
    }
    const result = toolResultRecord(event)
    if (result === undefined) continue
    const name = calls.get(result.callId)
    if (name === undefined) return undefined
    // A board commits on its result, not on the call or subsequent hooks in the same turn.
    if (start + index >= length && !result.isError && (name === 'blackboard_apply' || name === BOARD_ANIMATE_TOOL)) boardChanged = true
  }
  const before = start === length ? [] : projectTranscript(events.slice(0, length - start), log.renderKeys).messages
  const after = projectTranscript(events, log.renderKeys)
  const prefix = prior.count - before.length
  if (prefix < 0) return undefined
  let shared = 0
  while (shared < before.length && isDeepStrictEqual(before[shared], after.messages[shared])) shared++
  const error = events.some(event => event.type === 'turn/start' || event.type === 'turn/end') ? after.error : prior.error
  return {
    base: revision, count: prior.count, keep: prefix + shared, messages: after.messages.slice(shared), error,
    ...(next.tokens.usage === undefined ? {} : { usage: next.tokens.usage }),
    ...(boardChanged ? { board: projectBoardFromLog(log) } : {}),
  }
}

/** Keep a small cursor per live Session, never an extra copy of the transcript or board. */
export class TopicHistory {
  private readonly facts = new WeakMap<TopicLog['events'], Facts>()
  private readonly cursors = new WeakMap<object, Cursor>()

  read(log: TopicLog) {
    const previous = this.facts.get(log.events)
    if (previous !== undefined && previous.inherited === log.inheritedEventCount
      && previous.renderKeys === log.renderKeys && previous.settled === (log.renderKeys?.size ?? 0)) return previous
    const cursor = log.owner === undefined ? undefined : this.cursors.get(log.owner)
    const prior = cursor?.facts
    const next = historyFacts(log, prior !== undefined && extendsHistory(log, prior) ? prior : undefined)
    this.facts.set(log.events, next)
    return next
  }

  /** A missing, skipped or foreign revision always gets an authoritative full snapshot. */
  response(log: TopicLog, state: Update['state'], known?: string): Update | { kind: 'topic', topic: TopicSnapshot } {
    const facts = this.read(log)
    const update: Update = { kind: 'topic-update', historyRevision: facts.revision, state,
      ...(log.liveMessage === undefined ? {} : { liveMessage: log.liveMessage }) }
    if (known === facts.revision) return update
    if (log.owner !== undefined && known !== undefined && known === facts.base) {
      const prior = this.cursors.get(log.owner)
      if (prior?.facts.revision === known) {
        const splice = transcriptSplice(log, prior, facts)
        if (splice !== undefined) {
          this.cursors.set(log.owner, { facts, count: splice.keep + splice.messages.length, error: splice.error })
          return { ...update, splice }
        }
      }
    }
    return { kind: 'topic', topic: this.snapshot(log, state) }
  }

  snapshot(log: TopicLog, state: Update['state']): TopicSnapshot {
    const facts = this.read(log)
    const { usage } = facts.tokens
    const { messages, error } = topicMessages(log)
    const board = projectBoardFromLog(log)
    if (log.owner !== undefined) this.cursors.set(log.owner, { facts, count: messages.length - (log.liveMessage ? 1 : 0), error })
    return { ...state, historyRevision: facts.revision, messages, error, ...(usage === undefined ? {} : { usage }), board }
  }
}
