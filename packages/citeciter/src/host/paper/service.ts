import { stat } from 'node:fs/promises'
import { basename, isAbsolute } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { SessionId } from '@deepseek-ai/dsh-session'
import type { PeerScope } from '@deepseek-ai/dsh-typert-protocol'
import type { z } from 'zod'
import type { PAPER_SCHEMAS, PaperRecord, PaperSet, PaperStart } from '../../shared/paper.ts'
import type { TopicFeature, TopicHost } from '../feature.ts'
import type { ReaderViews } from '../reader/views.ts'
import { estimateTokens, MAX_RUN_PAGES, pageBody, pageNumbers, usageLimit, validRange } from './notes.ts'
import { PAPER_PROMPT, PaperRun } from './run.ts'
import { PaperSets, type Delta } from './sets.ts'
import { listFolders, prepareCode, readCodeOptions } from './code.ts'

type Estimated = z.infer<typeof PAPER_SCHEMAS.PaperEstimated>
type Started = z.infer<typeof PAPER_SCHEMAS.PaperStarted>

/** The click, not an open tab, is the only path that creates a Topic and submits a message. */
export class PaperService {
  readonly #ctx: Context
  readonly #host: TopicHost
  readonly #views: ReaderViews
  readonly #sets: PaperSets
  readonly #runs = new Map<string, PaperRun>()
  constructor(ctx: Context, host: TopicHost, views: ReaderViews) {
    this.#ctx = ctx; this.#host = host; this.#views = views; this.#sets = new PaperSets(host)
  }
  /** Keep this live: a resident paper Topic can receive ordinary questions after its first turn. */
  readerRun(topicId: string): { readonly active: boolean } | undefined { return this.#runs.get(topicId) }
  #commit(topicId: string, updates: Delta[], state?: PaperSet['state'], run?: PaperRun) {
    void this.#sets.apply(topicId, updates, state, run?.reason, run && (() => run.searched())).catch((error: unknown) => {
      this.#ctx.logger.warn('Cannot update paper marks for %s: %s', topicId, error)
    })
  }
  readonly feature: TopicFeature = {
    name: 'paper', applies: record => !!record.paper, prompt: PAPER_PROMPT, tools: ['paper_page', 'paper_note', 'paper_code'],
    fold: {
      restored: (id, events) => {
        const record = this.#host.paperTopic(id)
        if (!record) return
        const run = new PaperRun(record, this.#views)
        this.#runs.set(id, run)
        const updates: Delta[] = []
        let state: PaperSet['state'] | undefined
        for (const event of events) {
          const value = run.fold(event)
          if (typeof value === 'string') state = value
          else if (value) updates.push(value)
        }
        if (updates.length || state) this.#commit(id, updates, state, run)
      },
      appended: (id, event) => {
        const run = this.#runs.get(id), value = run?.fold(event)
        if (typeof value === 'string') {
          this.#commit(id, [], value, run)
          // Never cancel on history replay, after a completed turn, or for an ordinary follow-up.
          if (run?.reason && event.type !== 'turn/end') this.#host.resident(id)?.cancel({ kind: 'hook', reason: run.reason }, { keepInbox: true })
        } else if (value) this.#commit(id, [value])
      },
      released: id => { this.#runs.get(id)?.stop(); this.#runs.delete(id) },
    },
    setup: async (ctx, info) => {
      const run = this.#runs.get(info.topicId)
      run?.install(ctx, info, run.record.kind === 'code' ? await readCodeOptions(this.#host.assetsDir(info.topicId)) : undefined)
    },
    deleting: id => this.#sets.remove(id),
  }
  follow(peer: PeerScope, input: { handle: string; sourceId: string }, signal: AbortSignal) {
    const view = this.#views.view(peer, input.handle)
    if (view.sourceId !== input.sourceId) throw new Error('Reader belongs to a different source')
    return this.#sets.follow(input.sourceId, view.book.edition, AbortSignal.any([signal, peer.signal, view.onClose.signal]))
  }
  /** Use the live scope (which follows workspace changes), not the Session's initial header. */
  async #workspaceRoot(sourceId: string, signal: AbortSignal) {
    const id = SessionId(sourceId), session = this.#ctx.sessions.get(id)
    if (!session || session.header.origin === 'side' || session.header.origin === 'subagent' || this.#ctx.get('workingDirectory')?.host(session))
      return undefined
    const scope = await this.#views.workspace?.scopeOf(id, signal).catch((_unavailable: unknown) => undefined)
    signal.throwIfAborted()
    const root = scope?.workspaceRoot
    return root && isAbsolute(root) && basename(root) && await stat(root).then(s => s.isDirectory(), () => false) ? root : undefined
  }
  async folders(sourceId: string, signal: AbortSignal) {
    return listFolders(await this.#workspaceRoot(sourceId, signal), signal)
  }
  /** The wire range is never an authority for a selection. Use the same validated grant for
   * estimates, the click, all document tools, the notice and completion accounting. */
  #grant(peer: PeerScope, input: z.infer<typeof PAPER_SCHEMAS.PaperEstimate>) {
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
      if (!selectedPages.length || selectedPages.length > MAX_RUN_PAGES) throw new RangeError('Invalid paper range')
      return { pages: [selectedPages[0]!, selectedPages.at(-1)!] as [number, number], selectedPages }
    }
    if (!validRange(book.edition, input.pages)) throw new RangeError('Invalid paper range')
    return { pages: input.pages }
  }
  async estimate(peer: PeerScope, input: z.infer<typeof PAPER_SCHEMAS.PaperEstimate>, signal: AbortSignal): Promise<Estimated> {
    const view = this.#views.view(peer, input.handle)
    const { book } = view
    const grant = this.#grant(peer, input)
    const stop = AbortSignal.any([signal, peer.signal, view.onClose.signal, book.stop.signal])
    const model = await this.#host.topicModel(view.sourceId, stop)
    const picture = model && await this.#ctx.llm.resolveModelInfo(model.provider, model.model, stop)
      .then(info => !!info.inputModalities?.includes('image')).catch((_unavailable: unknown) => false)
    let pagesWithoutText = 0
    const text: string[] = []
    for (const n of pageNumbers(grant)) {
      stop.throwIfAborted()
      const page = await book.read(n, stop)
      if (!('page' in page)) throw new Error('Not a paper')
      const { body } = pageBody(page)
      if (!body.lines.length) pagesWithoutText++
      text.push(body.lines.join('\n'))
    }
    // No workspace bodies are read for an estimate.
    const code = input.kind === 'code' ? { selections: input.selections?.length ?? 0 } : undefined
    const tokens = estimateTokens(text, !!picture, code)
    return { pagesWithoutText, tokens, limit: usageLimit(tokens), ...(model && { model: { model: model.model, provider: model.provider } }) }
  }
  async start(peer: PeerScope, input: PaperStart, signal: AbortSignal): Promise<Started> {
    const view = this.#views.view(peer, input.handle)
    const { edition } = view.book
    if (!input.selections?.length && input.pages[1] - input.pages[0] >= MAX_RUN_PAGES) return { accepted: false, reason: 'too-many' }
    if (view.sourceId !== input.sourceId || view.book.transient ||
        (input.kind === 'notes' && (input.selections || input.folder))) return { accepted: false, reason: 'failed' }
    const existing = this.#host.paperTopics(input.sourceId).find(r => r.paper.requestId === input.requestId)
    if (existing) return { accepted: true, topicId: existing.topicId }
    let grant
    try { grant = this.#grant(peer, input) } catch (_invalid) { return { accepted: false, reason: 'failed' } }
    const [first, last] = grant.pages
    const stop = AbortSignal.any([signal, peer.signal, view.onClose.signal, view.book.stop.signal])
    const cwd = input.kind === 'code' ? await this.#workspaceRoot(input.sourceId, stop) : undefined
    if (input.kind === 'code' && !cwd) return { accepted: false, reason: 'workspace-unavailable' }
    const estimated = await this.estimate(peer, input, stop)
    if (estimated.pagesWithoutText === pageNumbers(grant).length) return { accepted: false, reason: 'no-text' }
    const paper: PaperRecord = { requestId: input.requestId, kind: input.kind, documentId: edition.documentId, revision: edition.revision,
      estimatedTokens: estimated.tokens, limit: estimated.limit, ...(input.folder && { folder: input.folder }), ...grant }
    const zh = input.language ? input.language === 'zh' : !/^[a-z][a-z .'-]{4,}$/iu.test(edition.title)
    const range = grant.selectedPages?.join(zh ? '、' : ', ') ?? (first === last ? `${first}` : `${first}–${last}`)
    const label = zh ? `第 ${range} 页` : `${first === last ? 'page' : 'pages'} ${range}`
    const title = `${edition.title.slice(0, 90)} · ${label}`
    const message = input.kind === 'code' ? zh ? `请把${label}的内容与代码实现对照起来。` : `Compare ${label} with the implementation.`
      : zh ? `请标出${label}的重点。` : `Mark what matters on ${label}.`
    const result = await this.#host.createSpecial({ sourceId: input.sourceId, cwd: cwd ?? '', paper, title, message,
      initialize: async id => {
        await this.#sets.initialize(id, paper)
        if (paper.kind === 'code') await prepareCode(this.#host.assetsDir(id), this.#views, peer, input.sourceId, paper,
          input.folder, input.selections ?? [], stop)
      } }, stop)
    if (result.accepted) {
      await this.#sets.announce(result.topicId)
      return result
    }
    if (result.topicId) await this.#sets.apply(result.topicId, [], 'failed')
    return { accepted: false, reason: result.reason === 'model-unavailable' ? result.reason : 'failed', ...(result.topicId && { topicId: result.topicId }) }
  }
  async stop(id: string) {
    const run = this.#runs.get(id), agent = this.#host.resident(id)
    if (!run?.active || !agent || !this.#host.paperTopic(id)) return { stopped: false }
    run.stop()
    agent.cancel({ kind: 'user' }, { keepInbox: true })
    await this.#sets.apply(id, [], 'stopped')
    return { stopped: true }
  }
  async close() {
    for (const run of this.#runs.values()) run.stop()
    this.#runs.clear(); await this.#sets.settle()
  }
}
