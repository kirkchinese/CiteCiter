/** One bounded, local comparison per explicit submission. The tool only reads that turn's snapshot. */
import { randomUUID } from 'node:crypto'
import { relative, resolve, sep } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import type { ContextFormed, MessageId, UserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId, type SessionEvent } from '@deepseek-ai/dsh-session'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-working-directory'
import type {} from '@deepseek-ai/dsh-workspace-changes'
import type { TopicAgentInfo, TopicFeature } from '../feature.ts'
import type { Config } from '../settings.ts'
import { attribute, compareSnapshots, render, verifyAttribution, type Recorded, type Report } from './changes.ts'
import { CheckFailure, Git, LostBaseline } from './git.ts'
import { identity, snapshot, WorkspaceStore } from './snapshot.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'citeciter-workspace': { kind: 'citeciter-workspace'; messageId: string; warning?: string } & ContextFormed
  }
}

const TOOL = 'workspace_changes'
const TIMEOUT = 'Workspace check timed out after 2 seconds. Re-read affected files before explaining them.'
const NO_GIT = 'Git is unavailable; only live conversation changes can be reported.'

interface Result { report: Report; text: string; commit?: () => void }
interface SessionState {
  sourceSeq: number; topicSeq: number; warning?: string | undefined; last?: string; edits: TopicEdits
  staged: Map<string, () => void>
}

function emptyState(): SessionState { return { sourceSeq: 0, topicSeq: 0, edits: new TopicEdits(), staged: new Map() } }

/** Host summaries vanish when a tab closes. Recover the Topic's own attribution from committed mutation metadata. */
export class TopicEdits {
  readonly #calls = new Set<string>()
  readonly #paths = new Map<string, { seq: number; turn: number; post: string | undefined }>()
  #cwd?: string

  append(event: SessionEvent): void {
    if (event.type === 'workspace-root/change') this.#cwd = event.data.cwd
    if (event.type === 'tool/call' && ['edit', 'write', 'apply_patch'].includes(event.data.name)) {
      this.#calls.add(event.data.callId)
      if (this.#calls.size > 128) this.#calls.delete(this.#calls.values().next().value!)
    }
    if (event.type !== 'tool/result' || !this.#calls.delete(event.data.message.toolCallId)) return
    if (event.data.message.isError || event.data.error) return
    const meta = event.data.meta as { path?: unknown; diffs?: { path?: unknown; newText?: unknown }[] } | undefined
    const diffs = Array.isArray(meta?.diffs) ? meta.diffs : [{ path: meta?.path }]
    for (const diff of diffs) {
      const path = diff?.path
      if (typeof path !== 'string' || !path || path.length > 4096) continue
      const key = this.#cwd ? resolve(this.#cwd, path) : path
      this.#paths.delete(key)
      const post = typeof diff.newText === 'string' ? identity(diff.newText.replaceAll('\r\n', '\n').trimEnd()) : undefined
      this.#paths.set(key, { seq: event.seq, turn: event.data.turn, post })
      if (this.#paths.size > 1024) this.#paths.delete(this.#paths.keys().next().value!)
    }
  }

  attribute(report: Report, root: string, cwd: string, since: number): void {
    if (!since || !this.#paths.size) return
    const changes = new Map(report.changes.map(row => [row.path, row]))
    for (const [path, edit] of this.#paths) {
      if (edit.seq < since) continue
      const row = changes.get(relative(root, resolve(cwd, path)).split(sep).join('/'))
      if (!row) continue
      const author = `this Topic, turn ${edit.turn}`
      if (row.author === 'outside this conversation') {
        row.author = author
        if (row.patch) {
          // Mutation metadata may describe just a fragment. A mismatch is not proof of sole authorship.
          if (edit.post && row.post === edit.post) continue
          row.author += edit.post && row.whole ? ', and later changes outside' : ' (also touched this path; other edits possible)'
        }
      } else if (!row.author.includes('this Topic,')) row.author += `; ${author} also touched this path`
    }
  }
}

/** A real deadline also covers slow filesystems and the time spent waiting for another snapshot writer. */
export async function bounded<T>(parent: AbortSignal, work: (signal: AbortSignal) => Promise<T>, ms = 2000): Promise<T> {
  const deadline = new AbortController()
  const timer = setTimeout(() => deadline.abort(new CheckFailure(TIMEOUT)), ms)
  const signal = AbortSignal.any([parent, deadline.signal])
  try {
    signal.throwIfAborted()
    return await Promise.race([work(signal), new Promise<never>((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })])
  } finally { clearTimeout(timer) }
}

function notice(messageId: string, result: Result): UserMessage {
  const warning = result.report.warning
  return {
    id: randomUUID() as MessageId, role: 'user',
    source: { kind: 'citeciter-workspace', form: 'notice', summary: 'Workspace changes', messageId, ...(warning ? { warning } : {}) },
    content: [{ type: 'text', text: result.text }],
  }
}

function changesTool(read: () => Report | undefined) {
  return defineTool({
    name: TOOL, host: 'independent', isConcurrencySafe: () => true,
    description: 'List workspace changes since the previous Topic message. Give up to 12 exact listed paths to read bounded unified diffs.',
    parameters: { paths: { type: 'array', items: { type: 'string' }, description: 'Exact repository-relative paths.' } },
    output: { schema: { type: 'string' }, render: (_args, text) => [{ type: 'text', text }] },
    async execute(args, exec) {
      const report = read()
      if (!report) return 'No workspace comparison available for this message.'
      if ((args.paths?.length ?? 0) > 12) return 'Ask for at most 12 files.'
      return bounded(exec.signal, signal => render(report, 'tool', args.paths, signal))
    },
  })
}

/** The host stores its comparisons only while the source is resident. Cache seqs, not file contents or events. */
export function workspaceFeature(ctx: Context, config: Pick<Config, 'workspaceChanges' | 'root'>): TopicFeature {
  const mode = () => config.workspaceChanges.get()
  const events = new Map<string, number[]>()
  const store = new WorkspaceStore(config.root)
  const excluded = [resolveDshHome(), resolve(config.root)]
  const restored = new Map<string, SessionState>()
  const pending = new Set<Promise<unknown>>()
  const disposed = new AbortController()
  const track = <T>(operation: Promise<T>) => {
    pending.add(operation)
    void operation.then(() => pending.delete(operation), () => pending.delete(operation))
    return operation
  }
  ctx.effect(() => async () => { disposed.abort(); await Promise.allSettled(pending) }, 'citeciter: workspace comparisons')
  ctx.on('session/event', (session, event) => {
    if (event.type !== 'workspace/changes' || mode() === 'off') return
    const history = events.get(session.id) ?? []
    history.push(event.seq)
    if (history.length > 64) history.shift()
    events.set(session.id, history)
  })
  ctx.on('session/disposed', session => { events.delete(session.id) })

  const check = async (info: TopicAgentInfo, state: SessionState, message: string, setting: 'files' | 'diffs', signal: AbortSignal): Promise<Result> => {
    const source = ctx.sessions.get(SessionId(info.sourceId))
    const working = ctx.get('workingDirectory')
    const cwd = source && working ? working.get(source) : info.sourceCwd
    if (source && working?.host(source)) throw new CheckFailure('The source workspace is remote; local comparison unavailable.')
    const { cursor, data } = await store.previous(info.topicId)
    const sourceSeq = source?.seq ?? state.sourceSeq
    const topicSeq = info.agent.session.seq
    const records: Recorded[] = []
    for (const [id, own, floor] of [[info.sourceId, false, Math.max(state.sourceSeq, cursor?.sourceSeq ?? 0)],
      [info.topicId, true, Math.max(state.topicSeq, cursor?.topicSeq ?? 0)]] as const) {
      if (floor > 0) for (const seq of events.get(id) ?? []) if (seq >= floor) records.unshift({ id: SessionId(id), seq, own })
    }
    let root = cwd
    const report: Report = { changes: [] }
    let save: (() => Promise<void>) | undefined
    try {
      const runtime = ctx.get('subprocess')
      if (!runtime) throw new CheckFailure(NO_GIT)
      const git = new Git(runtime)
      const status = await git.status(cwd, signal)
      root = status.root
      const repo = identity(root)
      const previous = cursor?.repo === repo ? data : undefined
      const current = await snapshot(root, status, previous, excluded, signal)
      if (previous) {
        try { report.changes = await compareSnapshots(git, root, previous, current, excluded, signal) }
        catch (error) {
          if (!(error instanceof LostBaseline)) throw error
          report.warning = error.message
        }
      } else if (cursor) report.warning = cursor.repo === repo ? 'The earlier snapshot expired. Recorded a new baseline.' : 'The source moved to a different worktree. Recorded a new baseline.'
      // Once the corresponding log entry is committed, caller cancellation cannot roll it back.
      save = () => store.save(info.topicId, { repo, message, sourceSeq, topicSeq }, current, cursor, new AbortController().signal)
    } catch (error) {
      signal.throwIfAborted()
      report.warning = error instanceof CheckFailure ? error.message : 'Workspace check unavailable. Verify affected files before explaining them.'
    }
    attribute(report, root, ctx.get('workspaceChanges'), records, excluded, signal)
    state.edits.attribute(report, root, info.sourceCwd, Math.max(state.topicSeq, cursor?.topicSeq ?? 0))
    await verifyAttribution(report, signal)
    const text = report.changes.length || report.warning ? await render(report, setting, [], signal) : ''
    signal.throwIfAborted()
    return { report, text, commit() {
      state.sourceSeq = sourceSeq
      state.topicSeq = topicSeq
      if (save) void track(save()).catch(error => ctx.logger.warn('Could not save the workspace baseline: %s', error))
    } }
  }

  return {
    name: 'workspace',
    get tools() { return mode() === 'off' ? [] : [TOOL] },
    fold: {
      restored(topicId, history) {
        const state = emptyState()
        for (const event of history) {
          if (mode() !== 'off') state.edits.append(event)
          if (event.type === 'user/message' && event.data.source.kind === 'citeciter-workspace') state.warning = event.data.source.warning
        }
        restored.set(topicId, state)
      },
      appended(topicId, event) {
        const state = restored.get(topicId)
        if (!state) return
        if (mode() !== 'off') state.edits.append(event)
        if (event.type !== 'user/message') return
        const commit = state.staged.get(event.data.id)
        if (commit) { state.staged.delete(event.data.id); commit() }
      },
      released(topicId) { restored.delete(topicId) },
    },
    setup(agentCtx, info) {
      const state = restored.get(info.topicId) ?? emptyState()
      restored.set(info.topicId, state)
      let latest: Report | undefined
      agentCtx.tools.register(changesTool(() => mode() === 'off' ? undefined : latest))
      agentCtx.on('agent/pre-step', async ({ signal }, next) => {
        const decision = await next()
        // An older uncommitted admission was cancelled or rejected by another listener.
        state.staged.clear()
        const setting = mode()
        if (decision.kind === 'reject' || signal.aborted || setting === 'off') return decision
        const messages: UserMessage[] = []
        for (const input of decision.messages) {
          if (input.source.kind !== 'user' || input.id === state.last) continue
          let result: Result
          try {
            result = await bounded(AbortSignal.any([signal, disposed.signal]), lifetime => track(check(info, state, input.id, setting, lifetime)))
          } catch (error) {
            if (signal.aborted || disposed.signal.aborted) return decision
            const warning = error instanceof CheckFailure ? error.message : 'Workspace comparison unavailable. Verify affected files before explaining them.'
            result = { report: { changes: [], warning }, text: warning }
          }
          const row = result.text && (result.report.changes.length || state.warning !== result.report.warning) ? notice(input.id, result) : undefined
          if (row) messages.push(row)
          state.staged.set(row?.id ?? input.id, () => {
            state.last = input.id
            latest = result.report
            state.warning = result.report.warning
            result.commit?.()
          })
        }
        if (!messages.length) return decision
        const items = [...decision.messages]
        const at = items.findIndex(message => 'form' in message.source && message.source.form === 'snapshot')
        items.splice(at < 0 ? items.length : at, 0, ...messages)
        return { ...decision, messages: items }
      })
    },
    deleting: topicId => store.remove(topicId),
  }
}
