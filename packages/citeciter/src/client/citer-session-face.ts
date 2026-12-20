import { t } from './i18n.ts'
import type { Context } from '@deepseek-ai/cordis'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SessionFace, SessionSnapshot } from '@deepseek-ai/dsh-api-session-controller/client'
import { SessionSeq, type SessionId } from '@deepseek-ai/dsh-session/types'
import type { MessageId } from '@deepseek-ai/dsh-llm'
import type { SessionRequestId } from '@deepseek-ai/dsh-api-session-controller/types'
import type {} from '../typert.remote-client.ts'
import type {} from '@deepseek-ai/dsh-api-session-controller/remote'
import type {} from '@deepseek-ai/dsh-commands/remote'
import type { NativeState } from '../native-session-contract.ts'
import { sameWireValue } from './response-guard.ts'

/** Native control state plus Citer's read-only view of the authoritative inbox. */
export interface CiterSessionSnapshot extends SessionSnapshot {
  readonly modelSelectionRequired?: boolean
  readonly queue: readonly (NativeState['queue'][number] & { id: MessageId; messageId: MessageId; rpcId?: SessionRequestId; content: import('@deepseek-ai/dsh-llm').ContentBlock[]; preview: string })[]
}

/**
 * History fields DSH 0.2.2-rc.3 added to the session snapshot. Citer's transcript is always complete, so its
 * native face never pages; spread rather than written inline so earlier snapshot types accept the literal.
 */
const COMPLETE_HISTORY = { historyWasPartial: false, historyLoadStatus: 'idle' as const }

type Submission = Parameters<SessionFace['beginSubmission']>[0]
type Retirement = Parameters<NonNullable<Submission['onRetire']>>[0]

/** Own the published SessionFace contract for Citer navigation. Sending, uploads and inbox mutations remain native DSH operations. */
export class CiterSessionFace implements SessionFace {
  private readonly store
  private readonly pending = new Map<SessionRequestId, Submission>()
  private readonly lifetime = new AbortController()
  private readonly emptyProjection = createSnapshotStore<unknown>(undefined)
  readonly projections = { faceOf: (_key: string) => this.emptyProjection }
  private observers = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private refreshing: Promise<void> | undefined
  private invalidated = false
  private nextRequestId: SessionRequestId | undefined

  /** Use the draft's durable identity for this explicit send, including retries after restart. */
  prepareSubmission(requestId: string): void { this.nextRequestId = requestId as SessionRequestId }

  constructor(private readonly ctx: Context, readonly sessionId: SessionId, private readonly onDeleted?: () => void) {
    this.store = createSnapshotStore<CiterSessionSnapshot>({
      sessionId, queue: [], pendingSubmissions: [], running: false, subagent: null, removed: false,
      openState: 'cold', openError: null, hasMore: false, loadingOlder: false, promptError: null,
      blank: true, lastAgentError: null, promptAttempted: false, awaitingFirstTurn: false,
      ...COMPLETE_HISTORY,
    })
  }

  getSnapshot = (): CiterSessionSnapshot => this.store.getSnapshot()
  subscribe = (listener: () => void): (() => void) => {
    this.observers++
    const release = this.store.subscribe(listener)
    this.schedule(0)
    return () => { release(); this.observers--; this.schedule() }
  }

  /** Establish ownership and obtain a real baseline before accepting composer work. */
  async ready(): Promise<void> { await this.refresh(); this.lifetime.signal.throwIfAborted() }

  private patch(patch: Partial<CiterSessionSnapshot>): void { this.store.set({ ...this.getSnapshot(), ...patch }) }

  private retire(id: SessionRequestId, outcome: Retirement): void {
    const input = this.pending.get(id)
    if (input === undefined) return
    this.pending.delete(id)
    this.patch({ pendingSubmissions: this.getSnapshot().pendingSubmissions.filter(row => row.requestId !== id) })
    input.onRetire?.(outcome)
    this.schedule()
  }

  beginSubmission(input: Submission) {
    this.lifetime.signal.throwIfAborted()
    const requestId = this.nextRequestId ?? crypto.randomUUID() as SessionRequestId
    this.nextRequestId = undefined
    this.pending.set(requestId, input)
    const current = this.getSnapshot()
    this.patch({ promptAttempted: true, pendingSubmissions: [...current.pendingSubmissions, {
      requestId, placement: current.running ? input.mode === 'steer' ? 'steering' : 'queued' : 'transcript',
      time: Date.now(), text: input.text, attachments: input.attachments,
    }] })
    this.schedule(0)
    return { requestId, abandon: () => this.retire(requestId, { reason: 'failed' }) }
  }

  prompt: SessionFace['prompt'] = async (content, mode, signal, requestId) => {
    const id = requestId ?? crypto.randomUUID() as SessionRequestId
    this.patch({ promptError: null, lastAgentError: null, promptAttempted: true })
    try {
      const result = await this.ctx.remote.session.prompt({ sessionId: this.sessionId, requestId: id, content, mode,
        clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }, AbortSignal.any([this.lifetime.signal, ...(signal === undefined ? [] : [signal])]))
      if (!result.ok) {
        this.retire(id, { reason: 'failed' })
        this.patch({ promptError: { op: 'send', error: result.error } })
      } else {
        this.patch({ blank: false })
        // Admission and observation are separate. A temporary read failure must
        // not turn an accepted send into a retry and duplicate the user's prompt.
        this.schedule(0)
      }
      return result
    } catch (error) { this.retire(id, { reason: 'failed' }); throw error }
  }

  /** Generic Citer attachment read; the installed SessionFace verb only supports images. */
  readCiterAttachment = async (attachmentId: string) => {
    const result = await this.ctx.remote.citeciter.request({ action: 'native-attachment', topicSessionId: this.sessionId, attachmentId }, this.lifetime.signal)
    if (!result.ok) return result
    if (result.value.kind === 'deleted') {
      if (result.value.sessionId !== this.sessionId) throw new Error(t('panel.response.sessionReceiptMismatch'))
      this.dispose()
      this.onDeleted?.()
      throw new Error(t('panel.error.attachmentGone'))
    }
    if (result.value.kind !== 'native-attachment') throw new Error(t('panel.response.nativeAttachmentMismatch'))
    return { ok: true as const, value: { attachment: result.value.attachment, data: Uint8Array.from(atob(result.value.data), char => char.charCodeAt(0)) } }
  }

  readAttachment: SessionFace['readAttachment'] = async attachment => {
    // DSH 0.2.1 passes the attachment id; 0.2.2 passes the image attachment reference.
    const reference: unknown = attachment
    const attachmentId = typeof reference === 'string' ? reference
      : typeof reference === 'object' && reference !== null && 'attachmentId' in reference ? String(reference.attachmentId) : ''
    if (attachmentId === '') throw new Error(t('panel.error.attachmentGone'))
    const result = await this.readCiterAttachment(attachmentId)
    if (!result.ok) return result
    if (!('mediaType' in result.value.attachment)) throw new Error(t('panel.error.downloadFile'))
    return { ok: true, value: { attachment: result.value.attachment, data: result.value.data } }
  }

  updateQueue: SessionFace['updateQueue'] = async (itemId, action) => {
    const result = await this.ctx.remote.session.updateQueue({ sessionId: this.sessionId, itemId, action })
    this.schedule(0)
    return result
  }
  cancel: SessionFace['cancel'] = async () => {
    const result = await this.ctx.remote.session.cancel({ sessionId: this.sessionId })
    if (!result.ok) this.patch({ promptError: { op: 'stop', error: result.error } })
    this.schedule(0)
    return result
  }
  rename: SessionFace['rename'] = async title => {
    const result = await this.ctx.remote.session.rename({ sessionId: this.sessionId, title })
    return result.ok ? { ok: true, value: { title: result.value.title, seq: SessionSeq(result.value.seq) } } : result
  }
  command: SessionFace['command'] = async line => {
    const result = await this.ctx.remote.commands.execute(this.sessionId, line, [])
    return result.ok ? { ok: true, value: { matched: result.value !== undefined } } : result
  }
  // Transcript history is already owned and fully materialized by Citer's
  // Topic reader. These native face verbs do not open the Host's history stage.
  loadOlder = async (): Promise<void> => {}
  loadThrough = async (): Promise<void> => {}
  /** DSH 0.2.2-rc.3 publishes deferred history pages through this; Citer never prepares one. */
  consumeOlder = (): boolean => false

  /** Inbox changes append Session events. The Topic reader owns the idle refresh cadence. */
  invalidate(): void { this.schedule(0) }

  private schedule(delay = 350): void {
    clearTimeout(this.timer)
    this.timer = undefined
    if (this.lifetime.signal.aborted || (this.observers === 0 && this.pending.size === 0)) return
    if (delay === 0) this.invalidated = true
    if (this.refreshing !== undefined) return
    if (this.invalidated) delay = 0
    else if (this.pending.size === 0 && this.getSnapshot().openState !== 'error') return
    this.timer = setTimeout(() => {
      this.timer = undefined
      void this.refresh().catch(() => { /* refresh publishes the read error and schedules recovery. */ })
    }, delay)
  }

  private refresh(): Promise<void> {
    if (this.refreshing !== undefined) return this.refreshing
    this.invalidated = false
    const operation = (async () => {
      const result = await this.ctx.remote.citeciter.request({ action: 'native-state', topicSessionId: this.sessionId, requestIds: [...this.pending.keys()].slice(0, 32) }, this.lifetime.signal)
      if (!result.ok) throw new Error(result.error.message)
      if (result.value.kind === 'deleted') {
        if (result.value.sessionId !== this.sessionId) throw new Error(t('panel.response.sessionReceiptMismatch'))
        this.dispose()
        this.onDeleted?.()
        return
      }
      if (result.value.kind !== 'native-state') throw new Error(t('panel.response.nativeStateMismatch'))
      if (this.lifetime.signal.aborted) return
      const state = result.value.state
      const next = { openState: 'open' as const, openError: null, running: state.running, blank: state.blank, lastAgentError: state.error,
        modelSelectionRequired: state.modelSelectionRequired === true,
        queue: state.queue.map(({ rpcId, ...row }) => ({ ...row, id: row.id as MessageId, messageId: row.id as MessageId,
          ...(rpcId === undefined ? {} : { rpcId: rpcId as SessionRequestId }),
          preview: row.text || t('panel.queue.attachment'), content: [{ type: 'text' as const, text: row.text }, ...row.attachments],
        })),
      }
      const current = this.getSnapshot()
      if (current.openState !== 'open' || current.running !== next.running || current.blank !== next.blank
        || current.lastAgentError !== next.lastAgentError || current.modelSelectionRequired !== next.modelSelectionRequired
        || !sameWireValue(current.queue, next.queue)) this.patch(next)
      for (const receipt of state.receipts) this.retire(receipt.requestId as SessionRequestId, { reason: 'observed', attachments: receipt.attachments.map(block => block.attachment) })
    })()
    this.refreshing = operation
    const finish = () => {
      this.refreshing = undefined
      this.schedule()
    }
    void operation.then(finish, error => {
      if (!this.lifetime.signal.aborted) this.patch({ openState: 'error', lastAgentError: String(error) })
      finish()
    })
    return operation
  }

  /** Stop polling and settle each owned submission exactly once when its owner closes or confirms deletion. */
  dispose(): void {
    if (this.lifetime.signal.aborted) return
    this.lifetime.abort()
    clearTimeout(this.timer)
    this.timer = undefined
    this.nextRequestId = undefined
    for (const id of this.pending.keys()) this.retire(id, { reason: 'failed' })
    this.patch({ removed: true, running: false, queue: [] })
  }
}
