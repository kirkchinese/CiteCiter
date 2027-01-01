import { randomUUID } from 'node:crypto'
import { stat } from 'node:fs/promises'
import { basename } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { SessionId } from '@deepseek-ai/dsh-session'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import type { z } from 'zod'
import type { PAPER_SCHEMAS, PaperPlanned, PaperFolderList, PaperFrame, PaperSet, PaperStart, PaperStarted } from '../../shared/paper.ts'
import { documentName } from '../../shared/reader.ts'
import type { TopicFeature, TopicHost } from '../feature.ts'
import { ReaderEvidence } from '../reader/evidence.ts'
import type { ReaderViews } from '../reader/views.ts'
import { within as inside } from '../workspace/snapshot.ts'
import { localRoot } from '../workspace-files.ts'
import { contextFile, listFolders, prepareCode, repositoryOf } from './code.ts'
import { pageBody, pageNumbers, validRange } from './notes.ts'
import { PaperSets, type RunAddress } from './sets.ts'
import { TopicPapers, type ClickRecord } from './turn.ts'

type Plan = z.infer<typeof PAPER_SCHEMAS.PaperPlan>
type Grant = { readonly pages: [number, number]; readonly selectedPages?: number[] }
/** Pages a plan checks for a text layer; a longer range is not read in full before the click. */
const CHECKED_PAGES = 40

/** The click is the only path that sends a message for a run. */
export class PaperService {
  readonly #ctx: Context
  readonly #host: TopicHost
  readonly #views: ReaderViews
  readonly #sets: PaperSets
  readonly #papers: TopicPapers
  /** Starts in flight per source, edition and kind: a second click joins the first. */
  readonly #starting = new Map<string, Promise<PaperStarted>>()
  /** Accepted starts by request id, so a repeated request returns the same run. */
  readonly #requests = new Map<string, PaperStarted>()
  /** Tools and log fold of runs inside a conversation; no persona text. */
  readonly feature: TopicFeature
  constructor(ctx: Context, host: TopicHost, views: ReaderViews, evidence?: ReaderEvidence) {
    this.#ctx = ctx; this.#host = host; this.#views = views; this.#sets = new PaperSets(host)
    this.#papers = new TopicPapers(host, views, evidence ?? new ReaderEvidence(host, views), this.#sets,
      (message, ...args) => ctx.logger?.warn(message, ...args))
    this.feature = { ...this.#papers.feature(), deleting: id => this.#sets.remove(id) }
  }
  /** Whether a writing set is still being written. */
  readonly live = (address: RunAddress) => this.#papers.live(address)

  /** Every run of the edition from any Topic and source, and the Topic this document belongs to for the source. */
  follow(peer: PeerScope, input: { handle: string; sourceId: string }, signal: AbortSignal) {
    const view = this.#views.view(peer, input.handle)
    if (view.sourceId !== input.sourceId) throw new Error('Reader belongs to a different source')
    return this.#follow(input.sourceId, view.book.edition, AbortSignal.any([signal, peer.signal, view.onClose.signal]))
  }
  async *#follow(sourceId: string, edition: { documentId: string; revision: string }, signal: AbortSignal): AsyncGenerator<PaperFrame> {
    const queue: PaperFrame[] = []
    let wake: (() => void) | undefined, dirty = false, baseline = false, ended = false
    let shown: string | undefined
    const inner = this.#sets.follow(edition as Parameters<PaperSets['follow']>[0], this.live, signal)
    const off = this.#host.onTopicChange(topicId => {
      const row = this.#host.topic(topicId)
      if (row && row.sourceId !== sourceId) return
      dirty = true; wake?.()
    })
    const abort = () => wake?.()
    signal.addEventListener('abort', abort, { once: true })
    const pump = (async () => {
      try { for await (const frame of inner) { queue.push(frame); if (frame.type === 'baseline') { baseline = true; dirty = true } wake?.() } }
      catch (error) { if (!signal.aborted) throw error }
      finally { ended = true; wake?.() }
    })()
    try {
      while (!signal.aborted) {
        if (queue.length) { yield queue.shift()!; continue }
        if (dirty && baseline) {
          dirty = false
          const topic = this.#host.documentTopic(sourceId, edition.documentId, edition.revision) ?? null
          const value = JSON.stringify(topic)
          if (value !== shown) { shown = value; yield { type: 'topic', topic }; continue }
        }
        if (ended) break
        await new Promise<void>(resolve => { wake = resolve })
        wake = undefined
      }
      await pump
    } finally { off(); signal.removeEventListener('abort', abort); void inner.return(undefined) }
  }

  /** Use the live scope (which follows workspace changes), not the Session's initial header. */
  async #workspaceRoot(sourceId: string, signal: AbortSignal) {
    const id = SessionId(sourceId), session = this.#ctx.sessions.get(id)
    if (!session || session.header.origin === 'side' || session.header.origin === 'subagent' || this.#ctx.get('workingDirectory')?.host(session))
      return undefined
    const scope = await this.#views.workspace?.scopeOf(id, signal).catch((_unavailable: unknown) => undefined)
    signal.throwIfAborted()
    const root = scope && localRoot(scope)
    return root && basename(root) && await stat(root).then(s => s.isDirectory(), () => false) ? root : undefined
  }
  /** The repository the document lies in, when it is not inside the source's folder. */
  async #documentRoot(peer: PeerScope, handle: string, sourceRoot: string | undefined) {
    const view = this.#views.view(peer, handle)
    const path = view.path ?? await view.book.origin()
    const repo = path && await repositoryOf(path)
    return repo && (!sourceRoot || !inside(sourceRoot, repo)) && !(sourceRoot && inside(repo, sourceRoot)) ? repo : undefined
  }
  async folders(sourceId: string, signal: AbortSignal, peer?: PeerScope, handle?: string): Promise<PaperFolderList> {
    const root = await this.#workspaceRoot(sourceId, signal)
    const source = await listFolders(root, signal)
    const repo = peer && handle ? await this.#documentRoot(peer, handle, root).catch((_closed: unknown) => undefined) : undefined
    const document = repo ? await listFolders(repo, signal) : undefined
    return { ...source, ...(document?.root && { document: { root: document.root, folders: document.folders, code: document.code } }) }
  }
  /** The wire range is never an authority for a selection: the plan, the click and the notice use the same validated pages. */
  #grant(peer: PeerScope, input: Plan): Grant {
    const { book, sourceId } = this.#views.view(peer, input.handle)
    if (input.kind === 'code' && input.selections?.length) {
      const pages = new Set<number>()
      for (const id of input.selections) {
        const { anchor } = this.#views.peek(peer, sourceId, id)
        if (anchor.documentId !== book.edition.documentId || anchor.revision !== book.edition.revision) throw new Error('Wrong selection edition')
        for (const part of anchor.parts) {
          if (part.kind !== 'page' || !validRange(book.edition, [part.page, part.page])) throw new Error('Invalid selection page')
          pages.add(part.page)
        }
      }
      const selectedPages = [...pages].sort((a, b) => a - b)
      if (!selectedPages.length) throw new RangeError('Invalid paper range')
      return { pages: [selectedPages[0]!, selectedPages.at(-1)!] as [number, number], selectedPages }
    }
    if (!validRange(book.edition, input.pages)) throw new RangeError('Invalid paper range')
    return { pages: input.pages }
  }
  /**
   * The Topic a start would write into: the one named, else the one that used the document last (product rule 7). A named
   * Topic that may not take a run gives its refusal rather than a fallback, so the plan and the click agree.
   */
  #topicFor(sourceId: string, edition: { documentId: string; revision: string }, topicId?: string):
    { topicId: string; title: string } | undefined | 'archived' | 'gone' | 'failed' {
    if (!topicId) return this.#host.documentTopic(sourceId, edition.documentId, edition.revision)
    const row = this.#host.topic(topicId)
    if (!row || row.deletionPending) return 'gone'
    if (row.sourceId !== sourceId || row.code) return 'failed'
    // An archived Topic is out of the lists, so a run there would spend tokens out of sight.
    return row.archived ? 'archived' : { topicId, title: row.title }
  }
  async plan(peer: PeerScope, input: Plan, signal: AbortSignal): Promise<PaperPlanned> {
    const view = this.#views.view(peer, input.handle)
    const topic = this.#topicFor(view.sourceId, view.book.edition, input.topicId)
    if (typeof topic === 'string') throw new Error(`Topic ${topic === 'failed' ? 'unavailable' : topic}`)
    return { ...await this.#plan(peer, input, topic?.topicId, signal), ...(topic && { topic }) }
  }
  /** What a run in `topicId` (its model), or in a new Topic when absent, would read: model and pages without text. */
  async #plan(peer: PeerScope, input: Plan, topicId: string | undefined, signal: AbortSignal): Promise<PaperPlanned> {
    const view = this.#views.view(peer, input.handle)
    const { book } = view
    const grant = this.#grant(peer, input)
    const stop = AbortSignal.any([signal, peer.signal, view.onClose.signal, book.stop.signal])
    // A run in an existing Topic uses that Topic's model, not the one a new Topic would inherit.
    const model = topicId ? await this.#host.currentModel(topicId, stop) : await this.#host.topicModel(view.sourceId, stop)
    let pagesWithoutText = 0
    for (const n of pageNumbers(grant).slice(0, CHECKED_PAGES)) {
      stop.throwIfAborted()
      const page = await book.read(n, stop)
      if (!('page' in page)) throw new Error('Not a paper')
      if (!pageBody(page).body.lines.length) pagesWithoutText++
    }
    return { pagesWithoutText, ...(model && { model: { model: model.model, provider: model.provider } }) }
  }
  /** A writing run of this kind and edition: the run a repeated click must show. */
  async #running(kind: PaperSet['kind'], documentId: string, revision: string): Promise<PaperStarted | undefined> {
    const found = this.#papers.running(kind, documentId, revision)
    const set = found && await this.#sets.current(found, this.live)
    return set?.state === 'writing' ? { accepted: true, topicId: found!.topicId, id: found!.id, set } : undefined
  }
  /** Runs are found and shared by edition across conversations, so another conversation's run is marked: shown, never this source's target. */
  #from(result: PaperStarted, sourceId: string): PaperStarted {
    if (!result.accepted) return result
    const { elsewhere: _marked, ...plain } = result
    return this.#host.topic(result.topicId)?.sourceId === sourceId ? plain : { ...plain, elsewhere: true }
  }
  async start(peer: PeerScope, input: PaperStart, signal: AbortSignal): Promise<PaperStarted> {
    const { book, sourceId } = this.#views.view(peer, input.handle)
    if (sourceId !== input.sourceId) return { accepted: false, reason: 'failed' }
    const known = this.#requests.get(input.requestId)
    if (known?.accepted) {
      const set = await this.#sets.current(known, this.live)
      return this.#from({ accepted: true, topicId: known.topicId, id: known.id, ...(set && { set }) }, input.sourceId)
    }
    const key = `${book.edition.documentId}\n${book.edition.revision}\n${input.kind}`
    const pending = this.#starting.get(key)
    // A click of another conversation on the same edition joins the pending start and is marked by its own source.
    if (pending) return this.#from(await pending, input.sourceId)
    const started = (async () => this.#from(await this.#running(input.kind, book.edition.documentId, book.edition.revision) ??
      await this.#start(peer, input, signal), input.sourceId))()
    this.#starting.set(key, started)
    try {
      const result = await started
      if (result.accepted) {
        this.#requests.set(input.requestId, result)
        if (this.#requests.size > 200) this.#requests.delete(this.#requests.keys().next().value!)
      }
      return result
    } finally { this.#starting.delete(key) }
  }
  async #start(peer: PeerScope, input: PaperStart, signal: AbortSignal): Promise<PaperStarted> {
    const view = this.#views.view(peer, input.handle)
    const { edition } = view.book
    if (view.sourceId !== input.sourceId || view.book.transient ||
        (input.kind === 'notes' && (input.selections || input.folder || input.root))) return { accepted: false, reason: 'failed' }
    let grant
    try { grant = this.#grant(peer, input) } catch (_invalid) { return { accepted: false, reason: 'failed' } }
    const stop = AbortSignal.any([signal, peer.signal, view.onClose.signal, view.book.stop.signal])
    let topicId: string | undefined
    if (input.target !== 'new') {
      const chosen = this.#topicFor(input.sourceId, edition, input.target.topicId)
      if (typeof chosen === 'string') return { accepted: false, topicId: input.target.topicId, reason: chosen }
      if (chosen?.topicId !== input.target.topicId) return { accepted: false, reason: 'failed' }
      topicId = chosen.topicId
      if (this.#host.resident(topicId)?.status === 'running') return { accepted: false, topicId, reason: 'running' }
    }
    return this.#send(peer, input, view, grant, stop, topicId)
  }
  async #send(peer: PeerScope, input: PaperStart, view: ReturnType<ReaderViews['view']>, grant: Grant, stop: AbortSignal,
    topicId: string | undefined): Promise<PaperStarted> {
    const { edition } = view.book
    const [first, last] = grant.pages
    const sourceRoot = input.kind === 'code' ? await this.#workspaceRoot(input.sourceId, stop) : undefined
    const cwd = input.kind !== 'code' ? undefined : input.root === 'document' ? await this.#documentRoot(peer, input.handle, sourceRoot) : sourceRoot
    if (input.kind === 'code' && !cwd) return { accepted: false, reason: 'workspace-unavailable' }
    const planned = await this.#plan(peer, input, topicId, stop)
    if (planned.pagesWithoutText === pageNumbers(grant).length) return { accepted: false, reason: 'no-text' }
    const zh = input.language ? input.language === 'zh' : !/^[a-z][a-z .'-]{4,}$/iu.test(edition.title)
    const range = grant.selectedPages?.join(zh ? '、' : ', ') ?? (first === last ? `${first}` : `${first}–${last}`)
    const label = zh ? `第 ${range} 页` : `${first === last ? 'page' : 'pages'} ${range}`
    const name = documentName(edition.title)
    const message = input.kind === 'code' ? zh ? `请把《${name}》${label}的内容与代码实现对照起来。` : `Compare ${label} of “${name}” with the implementation.`
      : zh ? `请标出《${name}》${label}的重点。` : `Mark what matters on ${label} of “${name}”.`
    let address: RunAddress | undefined, messageId: string | undefined
    try {
      topicId ??= await this.#host.createTopic(input.sourceId, name, stop)
      const id = randomUUID(), createdAt = Date.now()
      const click: ClickRecord = { id, requestId: input.requestId, kind: input.kind, documentId: edition.documentId, revision: edition.revision,
        title: edition.title.slice(0, 200), ...grant, createdAt, ...(input.folder && { folder: input.folder }),
        ...(input.root && { root: input.root }), ...(input.root === 'document' && cwd && { cwd }) }
      address = { topicId, id }
      await this.#sets.initialize(address, click, createdAt)
      await this.#host.addPaperRun(topicId, { id, kind: click.kind, documentId: click.documentId, revision: click.revision, pages: click.pages,
        ...(click.selectedPages && { selectedPages: click.selectedPages }), createdAt })
      if (input.kind === 'code') await prepareCode(contextFile(this.#host.assetsDir(topicId), id), this.#views, peer, input.sourceId, click,
        input.folder, input.selections ?? [], stop)
      messageId = randomUUID()
      this.#papers.expect(topicId, messageId, click)
      const sent = await this.#host.sendMessage(topicId, { id: messageId, text: message }, stop)
      if (!sent.accepted) {
        await this.#undo(address, messageId)
        return { accepted: false, topicId, reason: sent.reason === 'running' ? 'running' : sent.reason === 'unavailable' ? 'model-unavailable' : 'failed' }
      }
      this.#host.noteDocument(topicId, { documentId: edition.documentId, revision: edition.revision, title: edition.title })
      const set = await this.#sets.announce(address)
      return { accepted: true, topicId, id, ...(set && { set }) }
    } catch (error) {
      this.#ctx.logger?.warn('Could not start a run in %s: %s', topicId, error)
      if (address && messageId) await this.#undo(address, messageId).catch((_gone: unknown) => undefined)
      return { accepted: false, ...(topicId && { topicId }), reason: 'failed' }
    }
  }
  /** A start that sent nothing leaves nothing behind. */
  async #undo(address: RunAddress, messageId: string) {
    this.#papers.forget(address.topicId, messageId)
    await this.#sets.removeRun(address)
    await this.#host.removePaperRun(address.topicId, address.id)
  }
  async stop(address: RunAddress) {
    if (!this.#papers.stop(address)) return { stopped: false }
    await this.#sets.apply(address, [], 'stopped')
    return { stopped: true }
  }
  /** Remove one run; the Topic stays, and a running one is stopped first. */
  async remove(address: RunAddress) {
    if (!this.#host.topicRuns(address.topicId).some(run => run.id === address.id)) return { removed: false }
    if (this.live(address)) await this.stop(address)
    await this.#sets.removeRun(address)
    return { removed: await this.#host.removePaperRun(address.topicId, address.id) }
  }
  close() { return this.#sets.settle() }
}
