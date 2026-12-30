import { Remote } from '@deepseek-ai/dsh-typert-protocol'
import { anchor, flowPart, pagePart } from '@citeciter/reader'
import type { ReaderInput, ReaderResult } from '../../shared/reader.ts'
import type { PaperStart } from '../../shared/paper.ts'
import { PaperService } from '../paper/service.ts'
import type { TopicRemoteClass } from '../remote.ts'
import { ReaderEvidence } from './evidence.ts'
import { readerFeature } from './tools.ts'
import { owner, ReaderViews } from './views.ts'

/** Add the library and reader to the existing namespace. Every handle is scoped to its owning Remote peer. */
export function withReader<B extends TopicRemoteClass>(Base: B) {
  return class ReaderRemote extends Base {
    readonly reader = new ReaderViews(this.config.root)
    readonly readerEvidence = new ReaderEvidence(this.topicHost, this.reader)
    readonly paper = new PaperService(this.ctx, this.topicHost, this.reader, this.readerEvidence)

    constructor(...args: ConstructorParameters<TopicRemoteClass>) {
      super(...args)
      this.ctx.inject(['workspaceFiles'], scope => {
        scope.effect(() => {
          this.reader.workspace = scope.workspaceFiles
          return () => { this.reader.workspace = undefined }
        }, 'citeciter: reader workspace access')
      })
      this.ctx.effect(() => () => this.reader.close(), 'citeciter: reader resources')
      this.feature(readerFeature(this.reader, this.readerEvidence, this.topicHost))
      this.ctx.effect(() => () => this.paper.close(), 'citeciter: paper resources')
      this.feature(this.paper.feature)
    }

    @Remote({ name: 'paperFollow', mode: 'stream' })
    async *paperFollow(input: { handle: string; sourceId: string }, signal: AbortSignal) {
      yield* this.paper.follow(owner(this.ctx.invocation?.peer), input, signal)
    }
    @Remote('paperFolders')
    paperFolders(input: { sourceId: string; handle?: string }, signal: AbortSignal) {
      const peer = owner(this.ctx.invocation?.peer)
      return this.paper.folders(input.sourceId, signal, peer, input.handle)
    }
    @Remote('paperPlan')
    paperPlan(input: Parameters<PaperService['plan']>[1], signal: AbortSignal) {
      return this.paper.plan(owner(this.ctx.invocation?.peer), input, signal)
    }
    @Remote('paperStart')
    paperStart(input: PaperStart, signal: AbortSignal) {
      return this.paper.start(owner(this.ctx.invocation?.peer), input, signal)
    }
    @Remote('paperStop')
    paperStop(input: { topicId: string; id: string }, signal: AbortSignal) {
      owner(this.ctx.invocation?.peer); signal.throwIfAborted()
      return this.paper.stop(input)
    }
    @Remote('paperRemove')
    paperRemove(input: { topicId: string; id: string }, signal: AbortSignal) {
      owner(this.ctx.invocation?.peer); signal.throwIfAborted()
      return this.paper.remove(input)
    }

    @Remote({ name: 'library', mode: 'stream' })
    async *library(_input: ReaderInput<'library'>, signal: AbortSignal): AsyncGenerator<ReaderResult<'library'>> {
      owner(this.ctx.invocation?.peer)
      yield* this.reader.library.follow(signal)
    }
    @Remote('importBegin')
    importBegin(input: ReaderInput<'importBegin'>, signal: AbortSignal) {
      signal.throwIfAborted()
      return this.reader.library.begin(owner(this.ctx.invocation?.peer).id, input)
    }
    @Remote('importPut')
    importPut(input: ReaderInput<'importPut'>, signal: AbortSignal) {
      return this.reader.library.put(owner(this.ctx.invocation?.peer).id, input.uploadId, input.offset, Buffer.from(input.base64, 'base64'), signal)
    }
    @Remote('importFinish')
    async importFinish(input: ReaderInput<'importFinish'>, signal: AbortSignal) {
      return (await this.reader.library.finish(owner(this.ctx.invocation?.peer).id, input.uploadId, signal)).edition
    }
    @Remote('importCancel')
    async importCancel(input: ReaderInput<'importCancel'>, _signal: AbortSignal) {
      await this.reader.library.cancel(owner(this.ctx.invocation?.peer).id, input.uploadId)
      return { ok: true as const }
    }
    @Remote('readerOpen')
    readerOpen(input: ReaderInput<'readerOpen'>, signal: AbortSignal) {
      return this.reader.open(owner(this.ctx.invocation?.peer), input, signal)
    }
    @Remote('readerSave')
    readerSave(input: ReaderInput<'readerSave'>, signal: AbortSignal) {
      return this.reader.save(this.reader.view(owner(this.ctx.invocation?.peer), input.handle), signal)
    }
    @Remote('readerDelete')
    async readerDelete(input: ReaderInput<'readerDelete'>, signal: AbortSignal) {
      owner(this.ctx.invocation?.peer); signal.throwIfAborted()
      await this.reader.delete(input)
      return { ok: true as const }
    }
    @Remote('readerBytes')
    readerBytes(input: ReaderInput<'readerBytes'>, signal: AbortSignal) {
      return this.reader.bytes(this.reader.view(owner(this.ctx.invocation?.peer), input.handle), input, signal)
    }
    @Remote('readerAsset')
    readerAsset(input: ReaderInput<'readerAsset'>, signal: AbortSignal) {
      owner(this.ctx.invocation?.peer)
      return this.reader.asset(input, signal)
    }
    @Remote('readerOutline')
    async readerOutline(input: ReaderInput<'readerOutline'>, signal: AbortSignal) {
      signal.throwIfAborted()
      const { labels, outline } = this.reader.view(owner(this.ctx.invocation?.peer), input.handle).book.info
      return { labels, outline }
    }
    @Remote('readerFind')
    async readerFind(input: ReaderInput<'readerFind'>, signal: AbortSignal) {
      const { book } = this.reader.view(owner(this.ctx.invocation?.peer), input.handle)
      const result = await book.find(input.query, input.cursor, signal)
      const items = []
      for (const hit of result.items) {
        const shard = await book.read(hit.unit, signal)
        const part = 'page' in shard ? pagePart(shard, hit.match) : flowPart(shard, hit.match)
        items.push(part.kind === 'page' && !part.boxes.length ? hit : { ...hit, anchor: anchor(book.edition, [part]) })
      }
      return { ...result, items }
    }
    @Remote('readerValidate')
    readerValidate(input: ReaderInput<'readerValidate'>, signal: AbortSignal) {
      return this.reader.validate(this.reader.view(owner(this.ctx.invocation?.peer), input.handle), input, signal)
    }
    @Remote('readerPlace')
    async readerPlace(input: ReaderInput<'readerPlace'>, signal: AbortSignal) {
      signal.throwIfAborted()
      const view = this.reader.view(owner(this.ctx.invocation?.peer), input.handle)
      if (input.seq > view.seq && !view.book.transient) {
        view.seq = input.seq
        await view.book.place(input.place)
      }
      return { ok: true as const }
    }
    @Remote('readerNote')
    async readerNote(input: ReaderInput<'readerNote'>, signal: AbortSignal) {
      signal.throwIfAborted()
      const view = this.reader.view(owner(this.ctx.invocation?.peer), input.handle)
      return { notes: await view.book.note(input.id, input.note, input.expectedRev) }
    }
    @Remote('readerCitations')
    async readerCitations(input: ReaderInput<'readerCitations'>, signal: AbortSignal) {
      owner(this.ctx.invocation?.peer); signal.throwIfAborted()
      // A click on a link knows only its id; an id this Topic never committed is simply absent.
      if ('citationIds' in input) return { citations: await this.readerEvidence.links(input.topicId, input.citationIds) }
      return { citations: await this.readerEvidence.answer(input.topicId, input.messageId) }
    }
    @Remote({ name: 'readerFollow', mode: 'stream' })
    async *readerFollow(input: ReaderInput<'readerFollow'>, signal: AbortSignal): AsyncGenerator<ReaderResult<'readerFollow'>> {
      yield* this.reader.follow(this.reader.view(owner(this.ctx.invocation?.peer), input.handle), signal)
    }
    @Remote('readerCrop')
    async readerCrop(input: ReaderInput<'readerCrop'>, signal: AbortSignal) {
      signal.throwIfAborted()
      this.reader.reply(this.reader.view(owner(this.ctx.invocation?.peer), input.handle), input.jobId, input.png)
      return { ok: true as const }
    }
    @Remote('readerCover')
    readerCover(input: ReaderInput<'readerCover'>, signal: AbortSignal) {
      owner(this.ctx.invocation?.peer); signal.throwIfAborted()
      return this.reader.library.cover(input.documentId, input.revision)
    }
    @Remote('readerCoverPut')
    async readerCoverPut(input: ReaderInput<'readerCoverPut'>, signal: AbortSignal) {
      owner(this.ctx.invocation?.peer); signal.throwIfAborted()
      await this.reader.library.putCover(input.documentId, input.revision, Buffer.from(input.base64, 'base64'))
      return { ok: true as const }
    }
    @Remote('readerClose')
    async readerClose(input: ReaderInput<'readerClose'>, _signal: AbortSignal) {
      await this.reader.closeView(this.reader.view(owner(this.ctx.invocation?.peer), input.handle))
      return { ok: true as const }
    }
  }
}
