/**
 * Runs inside a Topic: marks or a code comparison that belong to one turn and one document. A click run starts
 * with its message and the `citeciter-paper` notice after it, which carries the whole record; a spoken run starts with
 * the first `paper_note` or `paper_code` on an opened document. Every result names its run, so the Topic log alone
 * rebuilds the sets, and a restart in the middle of a run leaves it `stopped`; nothing is sent again.
 */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type { MessageId, UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { z } from 'zod'
import { NOTE_KINDS, paperRunRefSchema, paperSetSchema, type PaperRunEntry, type PaperRunRef, type PaperSet } from '../../shared/paper.ts'
import type { TopicAgentInfo, TopicFeature, TopicHost } from '../feature.ts'
import type { ReaderEvidence } from '../reader/evidence.ts'
import type { ReaderViews } from '../reader/views.ts'
import { codeCall, codeNotice, contextFile, FileEvidence, readCodeOptions, type CodeOptions } from './code.ts'
import { noteCall } from './notes.ts'
import { docField, output, PAPER_PROMPT, PageWork, readMeta, refusedMeta, stepTokens } from './run.ts'
import { delta, type Delta, type PaperSets, type RunAddress, type RunFacts, type RunGrant } from './sets.ts'

const count = z.int().nonnegative()
/** The record a click notice carries. The log alone rebuilds the run from it. */
export const clickSchema = z.strictObject({
  id: z.uuid(), requestId: z.uuid(), kind: paperSetSchema.shape.kind, documentId: z.uuid(), revision: paperSetSchema.shape.revision,
  title: z.string().max(200), pages: paperSetSchema.shape.pages, selectedPages: paperSetSchema.shape.selectedPages, limit: count.optional(),
  folder: paperSetSchema.shape.folder, root: paperSetSchema.shape.root, cwd: z.string().max(4096).optional(), createdAt: count,
})
export type ClickRecord = z.infer<typeof clickSchema>

/** One run of the current turn. */
export class TurnRun implements RunFacts {
  readonly id: string
  readonly topicId: string
  kind: PaperSet['kind'] | undefined
  readonly documentId: string
  readonly revision: string
  readonly click: ClickRecord | undefined
  readonly createdAt: number
  readonly work: PageWork
  readonly #stop = new AbortController()
  /** Pages a spoken run has read this turn: they join its set. */
  readonly granted = new Set<number>()
  readonly #reading = new Set<number>()
  #usage = 0
  #reason: PaperSet['reason']
  finished = false
  /** Something was accepted. */
  marked = false
  /** Pages with a refused submission; true when every reason was an unreadable file. */
  readonly refusals = new Map<number, boolean>()
  /** The run's set and index entry exist. A spoken run gets them with its first mark. */
  persisted: boolean
  /** @param files - the files read and searched in the turn, also before the run began. */
  constructor(topicId: string, edition: { documentId: string; revision: string }, files: FileEvidence, click?: ClickRecord, kind?: PaperSet['kind'], id?: string, createdAt?: number) {
    this.topicId = topicId; this.documentId = edition.documentId; this.revision = edition.revision; this.click = click
    this.work = new PageWork(files)
    this.id = click?.id ?? id ?? randomUUID(); this.kind = click?.kind ?? kind; this.createdAt = click?.createdAt ?? createdAt ?? Date.now()
    this.persisted = !!click || !!id
  }
  get address(): RunAddress { return { topicId: this.topicId, id: this.id } }
  get ref(): PaperRunRef | undefined { return this.kind && { id: this.id, kind: this.kind, documentId: this.documentId, revision: this.revision } }
  get stopSignal() { return this.#stop.signal }
  get reason() { return this.#reason }
  /** Why nothing passed: only unreadable files, or places and fields that did not fit. */
  get unmatched(): 'files' | 'refused' { return this.refusals.size > 0 && [...this.refusals.values()].every(Boolean) ? 'files' : 'refused' }
  get reading() { return [...this.#reading].sort((a, b) => a - b) }
  get tokens() { return this.#usage }
  async searched() { return this.work.cwd && this.work.code ? this.work.files.verified(this.work.cwd, AbortSignal.timeout(2000)) : [] }
  stop(reason?: PaperSet['reason']) { if (reason) this.#reason = reason; this.#stop.abort(); this.finished = true; this.#reading.clear() }
  /** What the set asks for: the click's pages, or the pages a spoken run read. */
  grant(): RunGrant {
    const click = this.click
    if (click) return { kind: click.kind, documentId: click.documentId, revision: click.revision, pages: click.pages,
      ...(click.selectedPages && { selectedPages: click.selectedPages }),
      ...(click.folder && { folder: click.folder }), ...(click.root && { root: click.root }), createdAt: click.createdAt }
    const pages = [...this.granted].sort((a, b) => a - b)
    return { kind: this.kind ?? 'notes', documentId: this.documentId, revision: this.revision, growing: true, createdAt: this.createdAt,
      pages: pages.length ? [pages[0]!, pages.at(-1)!] : [1, 1], ...(pages.length && { selectedPages: pages }) }
  }
  entry(): PaperRunEntry {
    const grant = this.grant()
    return { id: this.id, kind: grant.kind, documentId: this.documentId, revision: this.revision, pages: grant.pages,
      ...(grant.selectedPages && { selectedPages: grant.selectedPages }), createdAt: this.createdAt }
  }
  read(page: number) { if (!this.work.done.has(page)) { this.#reading.add(page); if (!this.click) this.granted.add(page) } }
  mark(page: number) { this.work.done.add(page); this.#reading.delete(page); if (!this.click) this.granted.add(page) }
  count(usage: Parameters<typeof stepTokens>[0]) { this.#usage += stepTokens(usage) }
}

interface TopicState {
  readonly info: TopicAgentInfo | undefined
  /** Runs of the current turn by id; a document may have a marking and a comparing run at once. */
  readonly byId: Map<string, TurnRun>
  readonly calls: Map<string, string>
  /** Files the current turn read or searched; a new turn gets a new record, so a finishing run keeps its own. */
  files: FileEvidence
  /** The turn already got the working guide. */
  guided: boolean
}

type Change = { run: TurnRun; updates: Delta[]; state?: PaperSet['state'] }

/** Runs of Topics: their log fold, their tools and the click notices waiting for their message. */
export class TopicPapers {
  readonly #host: TopicHost
  readonly #views: ReaderViews
  readonly #evidence: ReaderEvidence
  readonly #sets: PaperSets
  readonly #warn: (message: string, ...args: unknown[]) => void
  readonly #states = new Map<string, TopicState>()
  /** Click runs whose message was sent and whose notice is not yet in the log, by Topic and message id. */
  readonly #pending = new Map<string, Map<string, ClickRecord>>()
  /** Progress last written per run, so only a change of page or tokens writes the set. */
  readonly #progress = new Map<string, string>()
  constructor(host: TopicHost, views: ReaderViews, evidence: ReaderEvidence, sets: PaperSets, warn: (message: string, ...args: unknown[]) => void) {
    this.#host = host; this.#views = views; this.#evidence = evidence; this.#sets = sets; this.#warn = warn
  }

  /** A run that is going on or whose message waits for its notice. */
  live(address: RunAddress): boolean {
    const run = this.#states.get(address.topicId)?.byId.get(address.id)
    if (run) return !run.finished
    return [...this.#pending.get(address.topicId)?.values() ?? []].some(click => click.id === address.id)
  }
  /** The run of a kind on an edition going on in any Topic. */
  running(kind: PaperSet['kind'], documentId: string, revision: string): RunAddress | undefined {
    for (const state of this.#states.values()) for (const run of state.byId.values())
      if (!run.finished && run.kind === kind && run.documentId === documentId && run.revision === revision) return run.address
    for (const [topicId, pending] of this.#pending) for (const click of pending.values())
      if (click.kind === kind && click.documentId === documentId && click.revision === revision) return { topicId, id: click.id }
    return undefined
  }
  /** Register a click run before its message is sent, so the pre-step finds it. */
  expect(topicId: string, messageId: string, click: ClickRecord) {
    const map = this.#pending.get(topicId) ?? new Map<string, ClickRecord>()
    map.set(messageId, click)
    this.#pending.set(topicId, map)
  }
  forget(topicId: string, messageId: string) {
    const map = this.#pending.get(topicId)
    map?.delete(messageId)
    if (!map?.size) this.#pending.delete(topicId)
  }
  /** Stop a run: its turn is cancelled; a click whose notice is not in yet is forgotten and its queued message dropped. */
  stop(address: RunAddress): boolean {
    const run = this.#states.get(address.topicId)?.byId.get(address.id)
    if (run && !run.finished) {
      run.stop()
      this.#host.resident(address.topicId)?.cancel({ kind: 'user' }, { keepInbox: true })
      return true
    }
    for (const [messageId, click] of this.#pending.get(address.topicId) ?? []) {
      if (click.id !== address.id) continue
      this.forget(address.topicId, messageId)
      // Without this the message would still run, without its notice, and the model might start a run of its own.
      this.#host.resident(address.topicId)?.cancel({ kind: 'user' }, { keepInbox: false })
      return true
    }
    return false
  }

  #commit(change: Change) {
    const { run, updates, state } = change
    if (!run.persisted || !run.kind) return
    const progress = `${run.reading.join()}|${run.tokens}|${[...run.granted].join()}`
    const moved = this.#progress.get(run.id) !== progress
    if (!updates.length && !state && !moved) return
    this.#progress.set(run.id, progress)
    if (state) this.#progress.delete(run.id)
    void this.#sets.apply(run.address, updates, state, run, run.grant()).catch((error: unknown) => {
      this.#warn('Cannot update the marks of run %s in %s: %s', run.id, run.topicId, error)
    })
  }

  /** The run a ref names; a run the log knows but this residency does not is rebuilt, its index entry too, unless removed. */
  #ensure(state: TopicState, topicId: string, ref: PaperRunRef, live: boolean): TurnRun {
    let run = state.byId.get(ref.id)
    if (run) return run
    run = new TurnRun(topicId, ref, state.files, undefined, ref.kind, ref.id)
    state.byId.set(run.id, run)
    if (!live) this.#restore(run, false)
    return run
  }
  /**
   * The log names a run, so its set and index entry can be rebuilt; a run the owner removed stays removed (its set is
   * refused by `PaperSets`), and an index entry a crash left behind after the removal goes.
   */
  #restore(run: TurnRun, click: boolean) {
    const { topicId, id } = run
    void (async () => {
      const indexed = this.#host.topicRuns(topicId).some(entry => entry.id === id)
      if (await this.#sets.removed(run.address)) {
        if (indexed) await this.#host.removePaperRun(topicId, id)
        return
      }
      if (indexed) return
      if (click) await this.#persist(run)
      else await this.#host.addPaperRun(topicId, run.entry())
    })().catch((error: unknown) => { this.#warn('Cannot restore run %s of %s: %s', id, topicId, error) })
  }
  async #persist(run: TurnRun) {
    await this.#sets.initialize(run.address, run.grant(), run.createdAt)
    await this.#host.addPaperRun(run.topicId, run.entry())
    run.persisted = true
  }

  #finish(state: TopicState, reason: string | undefined, changes: Change[]) {
    for (const run of state.byId.values()) {
      if (run.finished) continue
      // A run that ends normally with nothing but refused submissions found something; "nothing found" would be wrong.
      if (reason === 'completed' && !run.marked && run.refusals.size) run.stop(run.unmatched)
      const failed = run.reason ? 'failed' : undefined
      run.stop()
      changes.push({ run, updates: [], state: failed ?? (reason === 'completed' ? 'ready' : reason === 'aborted' || reason === 'interrupted' || !reason ? 'stopped' : 'failed') })
    }
  }

  #accept(topicId: string, state: TopicState, event: SessionEvent, live: boolean, changes: Change[]) {
    if (event.type === 'turn/start') state.files = new FileEvidence()
    else state.files.fold(event)
    switch (event.type) {
      case 'turn/start':
        this.#finish(state, undefined, changes)
        state.byId.clear(); state.calls.clear(); state.guided = false
        return
      case 'turn/end':
        this.#finish(state, event.data.reason.kind, changes)
        state.calls.clear()
        // A click is refused while the Topic answers, so a notice still missing after a turn will never come.
        if (live) for (const [messageId, click] of this.#pending.get(topicId) ?? []) {
          this.forget(topicId, messageId)
          void this.#sets.apply({ topicId, id: click.id }, [], 'stopped').catch((_gone: unknown) => undefined)
        }
        return
      case 'user/message': {
        const source = event.data.source
        if (source.kind !== 'citeciter-paper' || !source.run) return
        const parsed = clickSchema.safeParse(source.run)
        if (!parsed.success) return
        const click = parsed.data
        for (const [messageId, pending] of this.#pending.get(topicId) ?? []) if (pending.id === click.id) this.forget(topicId, messageId)
        if (state.byId.has(click.id)) return
        const run = new TurnRun(topicId, click, state.files, click)
        state.byId.set(run.id, run); state.guided = true
        if (!live) this.#restore(run, true)
        changes.push({ run, updates: [] })
        return
      }
      case 'assistant/message': {
        const usage = event.data.usage
        for (const run of state.byId.values()) {
          if (run.finished) continue
          run.count(usage)
          changes.push({ run, updates: [] })
        }
        return
      }
      case 'tool/call':
        if (/^paper_(page|note|code)$/u.test(event.data.name)) state.calls.set(event.data.callId, event.data.name)
        return
      case 'tool/result': {
        const name = state.calls.get(event.data.message.toolCallId)
        if (!name) return
        state.calls.delete(event.data.message.toolCallId)
        if (event.data.message.isError) return
        if (name === 'paper_page') {
          const read = readMeta.safeParse(event.data.meta)
          if (!read.success || !read.data.run) return
          const run = this.#ensure(state, topicId, read.data.run, live)
          if (run.finished) return
          run.read(read.data.page)
          changes.push({ run, updates: [] })
          return
        }
        const refused = refusedMeta.safeParse(event.data.meta)
        if (refused.success) this.#ensure(state, topicId, refused.data.run, live).refusals.set(refused.data.page, refused.data.files)
        const parsed = delta.safeParse(event.data.meta)
        if (!parsed.success || !parsed.data.run) return
        const ref = paperRunRefSchema.parse(parsed.data.run)
        const run = this.#ensure(state, topicId, ref, live)
        run.marked ||= parsed.data.notes.length + parsed.data.pairs.length > 0
        run.refusals.delete(parsed.data.page)
        run.mark(parsed.data.page)
        changes.push({ run, updates: [parsed.data] })
        return
      }
      default:
    }
  }

  #state(topicId: string, info?: TopicAgentInfo): TopicState {
    let state = this.#states.get(topicId)
    if (!state) {
      state = { info, byId: new Map(), calls: new Map(), files: new FileEvidence(), guided: false }
      this.#states.set(topicId, state)
    }
    return state
  }
  #flush(changes: Change[]) {
    const merged = new Map<TurnRun, Change>()
    for (const change of changes) {
      const old = merged.get(change.run)
      const state = change.state ?? old?.state
      merged.set(change.run, old ? { run: change.run, updates: [...old.updates, ...change.updates], ...(state && { state }) } : change)
    }
    for (const change of merged.values()) this.#commit(change)
  }

  readonly fold = {
    restored: (topicId: string, events: readonly SessionEvent[]) => {
      this.#states.delete(topicId)
      const state = this.#state(topicId), changes: Change[] = []
      for (const event of events) this.#accept(topicId, state, event, false, changes)
      // A restored agent runs no turn yet: a run the log left open was cut by a restart.
      this.#finish(state, undefined, changes)
      this.#flush(changes)
    },
    appended: (topicId: string, event: SessionEvent) => {
      const changes: Change[] = []
      this.#accept(topicId, this.#state(topicId), event, true, changes)
      this.#flush(changes)
    },
    released: (topicId: string) => {
      const state = this.#states.get(topicId)
      for (const run of state?.byId.values() ?? []) run.stop()
      this.#states.delete(topicId)
    },
  }

  /**
   * The document a call works on: named by doc (alias, citation or title), else the turn's click run's, the turn's only
   * run's, the only document the Topic knows, or the one the Topic is about. A refusal lists the Topic's documents.
   */
  async #edition(topicId: string, state: TopicState, doc: string | undefined): Promise<{ documentId: string; revision: string } | { error: string }> {
    const live = [...state.byId.values()].filter(run => !run.finished)
    if (!doc) {
      const clicks = live.filter(run => run.click)
      const editions = new Set((clicks.length ? clicks : live).map(run => `${run.documentId}\n${run.revision}`))
      const known = await this.#evidence.documents(topicId)
      if (editions.size === 1) { const [documentId, revision] = [...editions][0]!.split('\n') as [string, string]; return { documentId, revision } }
      if (!editions.size && known.length === 1) return known[0]!.receipt.anchor
      const own = known.length ? undefined : this.#host.topic(topicId)?.document
      if (!editions.size && own?.revision) return { documentId: own.documentId, revision: own.revision }
      return { error: known.length ? `Name the document with doc: ${known.map(row => `${row.doc} ${JSON.stringify(row.title)}`).join('; ')}.`
        : 'No document is known in this Topic yet. Open one with citer_open (query or file).' }
    }
    const receipt = await this.#evidence.resolve(topicId, doc)
    if (receipt) return receipt.anchor
    const known = await this.#evidence.documents(topicId)
    return { error: `No single document of this Topic fits ${JSON.stringify(doc.slice(0, 120))}.` +
      (known.length ? ` Its documents: ${known.map(row => `${row.doc} ${JSON.stringify(row.title)}`).join('; ')}.` : ' Open one with citer_open (query or file).') }
  }

  /** The run of this turn for an edition and kind: the click run first, then one of that kind, then one without a kind yet. */
  #run(state: TopicState, edition: { documentId: string; revision: string }, wanted: PaperSet['kind'] | undefined): TurnRun | undefined {
    const live = [...state.byId.values()].filter(run => !run.finished && run.documentId === edition.documentId && run.revision === edition.revision)
    if (!wanted) return live.find(run => run.click) ?? live[0]
    return live.find(run => run.kind === wanted) ?? live.find(run => !run.kind)
  }

  /** Tools of a Topic; their declarations are fixed from the Topic's first request. */
  install(ctx: Context, info: TopicAgentInfo) {
    const state = this.#state(info.topicId, info)
    const { topicId } = info
    ctx.on('agent/pre-step', async ({ signal }, next) => {
      const decision = await next()
      const pending = this.#pending.get(topicId)
      if (!pending?.size || signal.aborted || decision.kind === 'reject') return decision
      const messages = [...decision.messages]
      for (let i = messages.length - 1; i >= 0; i--) {
        const click = pending.get(messages[i]!.id)
        if (!click || messages[i]!.source.kind !== 'user') continue
        messages.splice(i + 1, 0, await this.#notice(topicId, click))
      }
      return { ...decision, messages }
    })
    const call = (action: 'read' | 'note' | 'code') => async (args: Record<string, unknown>, exec: { agent?: { session: { id: string } } | undefined; signal: AbortSignal }) => {
      const fail = (error: string, message: string) => JSON.stringify({ body: { error, message } })
      if (exec.agent?.session.id !== topicId) return fail('WRONG_TOPIC', 'This tool belongs to another Topic and cannot run here.')
      const doc = typeof args.doc === 'string' ? args.doc : undefined
      const { doc: _doc, ...rest } = args
      const wanted = action === 'code' ? 'code' : action === 'note' ? 'notes' : undefined
      let run: TurnRun | undefined
      try {
        const edition = await this.#edition(topicId, state, doc)
        if ('error' in edition) return fail('UNKNOWN_DOC', edition.error)
        run = this.#run(state, edition, wanted)
        if (!run) {
          const book = await this.#views.library.open(edition.documentId, edition.revision)
          if (!book.edition.pageCount) return fail('NOT_PDF', 'Marks and comparisons stand on PDF pages; this document is text. Explain it in the chat instead.')
          run = new TurnRun(topicId, edition, state.files)
          state.byId.set(run.id, run)
        }
      } catch (error) {
        exec.signal.throwIfAborted()
        return fail('PAGE_UNAVAILABLE', `The document could not be opened (${error instanceof Error ? error.message.slice(0, 160) : 'unknown'}). Try once more.`)
      }
      if (wanted && !run.kind) {
        run.kind = wanted
        if (wanted === 'code') { run.work.code = { selections: [] }; run.work.cwd = info.sourceCwd }
        this.#host.noteDocument(topicId, { documentId: run.documentId, revision: run.revision,
          title: (await this.#views.library.open(run.documentId, run.revision)).edition.title })
      }
      if (run.click?.kind === 'code' && !run.work.code) {
        run.work.code = await readCodeOptions(contextFile(this.#host.assetsDir(topicId), run.id))
          .catch((_missing: unknown) => ({ selections: [] }))
        run.work.cwd = run.click.cwd ?? info.sourceCwd
      }
      if (wanted && !run.persisted && (action === 'code' ? codeCall : noteCall).safeParse(rest).success) {
        // The first mark makes a spoken run visible: its set and index entry come before the result that names it.
        const page = typeof rest.page === 'number' ? rest.page : undefined
        if (page && run.work.reads.has(page)) run.granted.add(page)
        await this.#persist(run)
      }
      const first = action === 'read' && !run.work.reads.size
      const grant = { kind: run.kind ?? 'notes', documentId: run.documentId, revision: run.revision }
      const result = await run.work.execute(ctx, info, this.#views, grant, action, rest, exec.signal, run.stopSignal,
        run.kind && run.persisted ? run.ref : undefined, first ? 5000 : 0)
      if (action === 'read') {
        const value = JSON.parse(result) as { body: Record<string, unknown>; update?: unknown }
        const page = typeof rest.page === 'number' ? rest.page : undefined
        if (page && !value.body.error && !run.click) run.granted.add(page)
        const guide = !state.guided && !run.click && !value.body.error
        if (guide) state.guided = true
        if (!value.update && !value.body.error && page) value.update = { kind: 'paper-read', page, documentId: run.documentId, revision: run.revision }
        // How to mark, once per turn, for a run the model starts itself; it is never in the persona.
        return JSON.stringify(guide ? { ...value, body: { ...value.body, guide: PAPER_PROMPT } } : value)
      }
      return result
    }
    const page = { type: 'integer', required: true, description: 'Physical PDF page, starting at 1.' } as const
    ctx.tools.register(defineTool({ name: 'paper_page', host: 'independent', isConcurrencySafe: () => true, output,
      description: 'Show one PDF page of a document of this Topic as numbered lines, with its picture, to mark it (paper_note) or pair it with code (paper_code).',
      parameters: { page, doc: docField }, execute: call('read') }))
    ctx.tools.register(defineTool({ name: 'paper_note', host: 'independent', isConcurrencySafe: () => true, output,
      description: 'Mark one page; the marks appear on the page. none:true if nothing is worth marking. Up to 8 notes per call; accepted ones stay if one is refused, and a refused one says why.',
      parameters: { page, doc: docField, none: { type: 'boolean' }, notes: { type: 'array',
        description: `Objects: {lines:[first,last] inclusive or [n], quote:verbatim, kind:${NOTE_KINDS.join('/')}, title, text, weight:1 essential/2 useful/3 detail}.` } },
      execute: call('note') }))
    ctx.tools.register(defineTool({ name: 'paper_code', host: 'independent', isConcurrencySafe: () => true, output,
      description: 'Pair passages of one page with the code that implements them. File ranges, not source text. none:true if nothing applies.',
      parameters: { page, doc: docField, none: { type: 'boolean' }, pairs: { type: 'array',
        description: 'Up to 8 {title,text,verdict:same|variant|differs|missing|extra,lines:[first,last],quote,parts:[{label,lines,quote}],code:[{path,from,to,marks:[{line,label,part}]}]}. part: index of an entry in parts, 0 for the first; omit it for a step the paper does not mention. selection:n instead of lines+quote for a picked passage. path: relative to the chosen folder or absolute; at most 120 lines per block. missing: omit code; text begins with one sentence on which case it is (not code at all; code expected but not in this folder; searched but unsure). extra: omit quote and lines.' },
        remark: { type: 'string', description: 'One sentence when most passages have no counterpart: whether this folder looks like the code of this document at all.' } },
      execute: call('code') }))
  }

  /** The notice after a click's message: the whole record, and the working instructions that are not in the persona. */
  async #notice(topicId: string, click: ClickRecord): Promise<UserMessage> {
    const grant = click.selectedPages?.join(', ') ?? `${click.pages[0]} through ${click.pages[1]} inclusive`
    const code = click.kind === 'code' ? await readCodeOptions(contextFile(this.#host.assetsDir(topicId), click.id))
      .catch((_missing: unknown): CodeOptions => ({ selections: [] })) : undefined
    const where = click.root === 'document' && click.cwd ? `\nThe code lies in ${JSON.stringify(click.cwd)}; read it with absolute paths there.` : ''
    return { id: randomUUID() as MessageId, role: 'user',
      source: { kind: 'citeciter-paper', requestId: click.requestId, run: click, form: 'notice', summary: `${click.title.slice(0, 60)} · PDF ${grant}` },
      content: [{ type: 'text', text: `${PAPER_PROMPT}\nThe user asked for physical pages ${grant} of ${JSON.stringify(click.title)}; doc may be omitted in paper tools.` +
        `${code ? `\n${codeNotice(code)}${where}` : ''}` }] }
  }

  /** Tools and fold of every Topic but a code lecture, which has its own pairs; no persona text. */
  feature(): TopicFeature {
    return { name: 'paper', applies: record => !record.code, fold: this.fold, setup: async (ctx, info) => {
      await this.#named(info.topicId)
      this.install(ctx, info)
    } }
  }

  /** Up to alpha.3 a Topic did not record the document of its run. Its row, and so its reader, get it when it first opens. */
  async #named(topicId: string) {
    const run = this.#host.topic(topicId)?.document ? undefined : this.#host.topicRuns(topicId).at(-1)
    if (!run) return
    const { documentId, revision } = run
    const row = (await this.#views.library.documents()).find(({ edition }) => edition.documentId === documentId && edition.revision === revision)
    if (row) this.#host.noteDocument(topicId, { documentId, revision, title: row.edition.title })
  }
}
