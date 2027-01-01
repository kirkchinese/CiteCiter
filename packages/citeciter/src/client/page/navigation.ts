/** Every way into a Topic or a document from inside the page. Apart from the frame, so tests can run it. */
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { readerFormat } from '../../shared/reader.ts'
import type { CiterController } from '../controller.ts'
import { newId } from '../new-id.ts'
import { failureReason } from '../streams.ts'
import type { PageView, PageViewProps } from './contract.ts'
import type { Seat } from './seat.ts'
import type { PageT, ShellParts } from './shell.tsx'

/** Every way to move inside the page; the same object for the page's lifetime. */
export type PageNav = Pick<PageViewProps, 'navigate' | 'openTopic' | 'openDocument' | 'importDocument' | 'prepareDraft' | 'ask' | 'openConversation' | 'back'>

/** Base64 of an upload chunk, in slices small enough for one argument list. */
async function base64(blob: Blob): Promise<string> {
  const data = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(binary)
}

/**
 * Navigation inside the page. A Topic shown here is also the selection the controller pins, so a draft waits for the
 * same live Session the page renders.
 * @param deps - the page's parts used here.
 * @param t - the page's words.
 * @param origin - the conversation he came from, if the page lists it.
 * @param seat - the session a Topic beside no conversation takes its folder and model from.
 * @returns the page's ways in.
 */
export function navigation(deps: Pick<ShellParts, 'ctx' | 'store' | 'controller' | 'feeds' | 'layout'>, t: PageT, origin: () => string | undefined, seat: () => Promise<Seat>): PageNav {
  const { ctx, store, controller } = deps
  const remote = ctx.remote.citeciter
  const failed = (error: unknown): void => { controller.notify(t('notice.actionFailed', { message: failureReason(t, error) })) }
  type Say = (text: string) => void
  const toast: Say = text => { controller.notify(text) }
  /**
   * The conversation a new Topic goes beside: the one named, else the one he came from; without one the Topic stands
   * alone in `seat`. `say` gets the reason when there is none.
   */
  const beside = async (sourceId?: string, say = toast): Promise<{ readonly sourceId: string; readonly standalone?: true } | undefined> => {
    const named = sourceId ?? origin()
    if (named) return { sourceId: named }
    try {
      const found = await seat()
      if ('id' in found) return { sourceId: found.id, standalone: true }
      say(t(found.missing === 'loading' ? 'page.stillLoading' : 'page.noConversation'))
    } catch (error: unknown) { say(t('page.noSession', { message: failureReason(t, error) })) }
    return undefined
  }
  const prepared = async (input: Parameters<typeof remote.prepare>[0]): Promise<string | undefined> => {
    try {
      const result = await remote.prepare(input)
      if (result.ok) return result.value.topicId
      failed(result.error)
    } catch (error: unknown) { failed(error) }
    return undefined
  }
  const show = (sourceId: string, topicId: string, extra?: Pick<Extract<PageView, { kind: 'topic' }>, 'stage' | 'document'>): void => {
    store.go({ kind: 'topic', sourceId, topicId, ...extra })
    controller.openTopic(sourceId, topicId)
  }
  /**
   * Fill the composer of a new Topic through the controller, the side tab's path: it reuses an unused blank one and
   * waits for the source's previous handoff. The page follows the Topic while it binds. If the draft never reaches the
   * composer, the controller has said why and the page goes back to where the text still is, unless he moved on
   * himself. The same request twice at once (a double click) is one request.
   */
  const pending = new Map<string, Promise<string | undefined>>()
  const compose = (request: Parameters<CiterController['compose']>[0], say?: Say): Promise<string | undefined> => {
    const { sourceId } = request
    const key = JSON.stringify([sourceId, request.standalone, request.prompt, request.quote])
    const running = pending.get(key)
    if (running !== undefined) return running
    const { view: before } = store.getSnapshot()
    const run = controller.compose(request, say).then((topicId) => {
      const { view } = store.getSnapshot()
      if (topicId === undefined && view !== before && view.kind === 'topic' && view.sourceId === sourceId) store.go(before)
      return topicId
    }).finally(() => { pending.delete(key) })
    pending.set(key, run)
    return run
  }
  const nav: PageNav = {
    navigate: view => { store.go(view) },
    openTopic: (sourceId, topicId, stage) => { show(sourceId, topicId, { stage }) },
    async openDocument(sourceId, document, options) {
      const place = options.topicId === undefined ? await beside(sourceId) : { sourceId }
      const topicId = options.topicId ?? (place && await prepared({ ...place, target: 'active', document: { ...document, title: options.title } }))
      if (place === undefined || topicId === undefined) return
      show(place.sourceId, topicId, { stage: 'document', document })
      if (options.page !== undefined) store.ask({ sourceId: place.sourceId, topicId, stage: 'document', document, hint: { page: options.page } })
    },
    async importDocument(sourceId, file) {
      const format = readerFormat(file.name)
      if (!format) {
        controller.notify(t('page.importFailed', { message: file.name }))
        return false
      }
      let uploadId: string | undefined
      try {
        const call = async <V,>(result: Promise<{ ok: true; value: V } | { ok: false; error: unknown }>): Promise<V> => {
          const settled = await result
          if (!settled.ok) throw settled.error
          return settled.value
        }
        let state = await call(remote.importBegin({ requestId: newId(), format, name: file.name, size: file.size }))
        uploadId = state.uploadId
        while (state.nextByte < file.size) {
          const offset = state.nextByte
          state = await call(remote.importPut({ uploadId, offset, base64: await base64(file.slice(offset, offset + state.maxChunk)) }))
          if (state.nextByte <= offset || state.nextByte > file.size) throw new Error('Invalid upload acknowledgement')
        }
        const edition = await call(remote.importFinish({ uploadId }))
        uploadId = undefined
        await nav.openDocument(sourceId, { documentId: edition.documentId, revision: edition.revision }, { title: edition.title })
        return true
      } catch (error: unknown) {
        if (uploadId !== undefined) await remote.importCancel({ uploadId }).catch((_disconnected: unknown) => undefined)
        controller.notify(t('page.importFailed', { message: failureReason(t, error) }))
        return false
      }
    },
    async prepareDraft(request) {
      const place = await beside(request.sourceId)
      if (place === undefined) return false
      const title = request.title?.trim().slice(0, 200)
      return (await compose({ ...place, title: title || undefined, prompt: request.prompt, quote: request.quote })) !== undefined
    },
    async ask(sourceId, text) {
      let why: string | undefined
      const say: Say = (reason) => { why = reason }
      const place = await beside(sourceId, say)
      const topicId = place && await compose({ ...place, prompt: text }, say)
      if (topicId === undefined) {
        why ??= t('notice.unavailable')
        // The field shows the reason next to the text; elsewhere on the page only a toast can.
        if (store.getSnapshot().view.kind !== 'home') toast(why)
        return why
      }
      // Without a model DSH would send to a provider without a key and answer with its error; the text waits in the composer.
      if (deps.feeds.get(place!.sourceId).getSnapshot().topics.topics.find(topic => topic.topicId === topicId)?.modelSelectionRequired) {
        toast(t('page.chooseModel'))
        return undefined
      }
      // The text is in the composer now; if DSH cannot submit it, it stays there for him to send and DSH says why.
      const binding = ctx.sessions.binding(topicId as SessionId)
      if (binding === undefined) toast(t('page.notSent'))
      else ctx.conversation.input.for(binding.ctx).submit()
      return undefined
    },
    openConversation(sourceId) {
      deps.layout.selectPanel(null)
      ;(ctx.get('uiWorkspace') as { openSession(id: SessionId): void } | undefined)?.openSession(sourceId as SessionId)
    },
    back() { deps.layout.selectPanel(null) },
  }
  return nav
}
