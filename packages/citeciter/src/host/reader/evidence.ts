import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { textHash, type Anchor, type Unit } from '@citeciter/reader'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { z } from 'zod'
import { documentEvidenceSchema, readerCitationSchema, type ReaderCitation } from '../../shared/reader.ts'
import { EVIDENCE_SOURCE, messageText, quotesOf } from '../evidence.ts'
import type { EvidenceClaim, EvidenceProvider, TopicHost, TopicLogFold } from '../feature.ts'
import { within } from '../paper/notes.ts'
import { atomic, directory, readJson, Serial } from './files.ts'
import { owner, type ReaderViews } from './views.ts'

const code = z.string().regex(/^C[A-Za-z0-9_-]{16}$/u)
const digest = z.string().regex(/^[0-9a-f]{64}$/u)
const linkSchema = z.object({ citationId: code, hash: digest })
const grantSchema = linkSchema.extend({ kind: z.literal('document'), doc: z.string().regex(/^D[a-f0-9]{8}$/u),
  quoteHash: digest, quote: z.int().nonnegative(), bytes: z.int().nonnegative() })
const toolLinks = z.strictObject({ kind: z.literal('reader-citations'), links: z.array(linkSchema).max(10) })
const receiptSchema = readerCitationSchema.extend({
  doc: z.string().regex(/^D[a-f0-9]{8}$/u), sourceId: z.string().min(1), topicId: z.string().min(1),
  kind: z.enum(['ask', 'quote', 'tool']), created: z.int().positive(), png: z.string().max(2_796_204).optional(),
})
export type Receipt = z.infer<typeof receiptSchema>
export type Link = z.infer<typeof linkSchema>

function unitOf(p: Anchor['parts'][number]): Unit { return p.kind === 'page' ? p.page : p.unit }
export function grantedUnits(receipt: Receipt): Unit[] {
  return receipt.kind === 'ask' ? [...new Set(receipt.anchor.parts.map(unitOf))] : []
}
function location(anchor: Anchor) {
  return [...new Set(anchor.parts.map(p => p.kind === 'page' ? `PDF ${p.page}` : `L${p.line ?? 1}`))].join(', ')
}
function quoteFor(record: Receipt) {
  const body = record.anchor.parts.map(p => p.quote?.exact ?? 'Selected region').join('\n')
  return `[cite:${record.citationId}] doc="${record.doc}" · ${location(record.anchor)} · ${record.title.replace(/[\r\n]/gu, ' ')}\n${body}`.replace(/\r\n?/gu, '\n')
}
function citeId() { return `C${randomBytes(12).toString('base64url')}` }

/** All parallel and nested pulls on one Topic share this ledger; only turn/start resets it. */
export class TurnLedger {
  readonly serial = new Serial()
  calls = 6
  bytes = 24 * 1024
  images = 2
  pixels = 3_000_000
  active = true
  reserve() {
    if (!this.active || this.calls <= 0 || this.bytes < 256) return false
    this.calls--
    return true
  }
}

interface State {
  grants: Map<string, Link>
  links: Map<string, string>
  messages: Map<string, string[]>
  answers: Map<string, string[]>
  calls: Set<string>
  ledger?: TurnLedger
}

/** A pending receipt alone grants nothing. A committed notice must match the exact committed human blockquote and Topic. */
export class ReaderEvidence {
  readonly #host: TopicHost
  readonly #views: ReaderViews
  readonly #states = new Map<string, State>()
  constructor(host: TopicHost, views: ReaderViews) { this.#host = host; this.#views = views }
  #state(topicId: string): State {
    let state = this.#states.get(topicId)
    if (!state) {
      state = { grants: new Map(), links: new Map(), messages: new Map(), answers: new Map(), calls: new Set() }
      this.#states.set(topicId, state)
    }
    return state
  }
  ledger(topicId: string) { return this.#states.get(topicId)?.ledger }
  /** A correction hint, not an implicit grant. Never expose another Topic's aliases. */
  soleAlias(topicId: string): string | undefined {
    const grants = this.#states.get(topicId)?.grants
    return grants?.size === 1 ? grants.keys().next().value : undefined
  }
  #folder(topicId: string) { return join(this.#host.assetsDir(topicId), 'reader') }
  async #store(record: Receipt): Promise<Link> {
    const folder = await directory(this.#folder(record.topicId))
    const safe = receiptSchema.parse(record)
    await atomic(join(folder, `${safe.citationId}.json`), safe, 4 * 1024 * 1024)
    return { citationId: safe.citationId, hash: textHash(JSON.stringify(safe)) }
  }
  async #get(topicId: string, id: string, hash?: string): Promise<Receipt> {
    const record = await readJson(join(this.#folder(topicId), `${code.parse(id)}.json`), receiptSchema, 4 * 1024 * 1024)
    if (record.topicId !== topicId || record.citationId !== id || (hash && hash !== textHash(JSON.stringify(record))))
      throw new Error('Invalid citation receipt')
    return record
  }
  async grant(topicId: string, doc: string): Promise<Receipt | undefined> {
    const link = this.#states.get(topicId)?.grants.get(doc)
    if (!link) return
    const receipt = await this.#get(topicId, link.citationId, link.hash)
    return this.#allowed(receipt) ? receipt : undefined
  }
  #allowed(receipt: Receipt) {
    const paper = this.#host.paperTopic?.(receipt.topicId)
    return !paper || (receipt.anchor.documentId === paper.documentId && receipt.anchor.revision === paper.revision &&
      receipt.anchor.parts.every(part => part.kind === 'page' && within(paper, part.page)))
  }
  async cite(receipt: Receipt, anchor: Anchor) {
    return this.#store({ topicId: receipt.topicId, sourceId: receipt.sourceId, title: receipt.title,
      doc: receipt.doc, anchor, kind: 'tool', citationId: citeId(), created: Date.now() })
  }
  async links(topicId: string, ids: string[]): Promise<ReaderCitation[]> {
    const result: ReaderCitation[] = []
    const state = this.#states.get(topicId)
    if (!state) return result
    for (const id of new Set(ids)) {
      const hash = state.links.get(id)
      if (!hash) continue
      const record = await this.#get(topicId, id, hash).catch((_missingReceipt: unknown) => undefined)
      if (record) result.push({ citationId: id, anchor: record.anchor, title: record.title })
    }
    return result
  }
  /** Only resolve identifiers already committed before this answer, not later guesses. */
  answer(topicId: string, messageId: string) {
    return this.links(topicId, this.#states.get(topicId)?.answers.get(messageId) ?? [])
  }

  readonly provider: EvidenceProvider = {
    kind: 'document',
    prepare: async ({ topicId, sourceId, peer, input, signal }) => {
      const { intent, selectionId } = documentEvidenceSchema.parse(input)
      const selected = this.#views.take(owner(peer), sourceId, selectionId)
      const book = await this.#views.library.open(selected.anchor.documentId, selected.anchor.revision)
      const record: Receipt = { kind: intent, doc: `D${randomBytes(4).toString('hex')}`, topicId, sourceId,
        citationId: citeId(), created: Date.now(), title: book.edition.title,
        anchor: await book.validate(selected.anchor, signal), ...(selected.png && { png: selected.png }) }
      if (!this.#allowed(record)) throw new Error('Selection outside paper grant')
      await this.#store(record)
      return { evidenceId: record.citationId, quote: quoteFor(record), summary: `${record.title} · ${location(record.anchor)}` }
    },
    claim: async ({ topicId, sourceId, message, quotes, claimed, signal }) => {
      const found: EvidenceClaim[] = []
      if (message.source.kind !== 'user') return found
      for (let i = 0; i < quotes.length && found.length < 8; i++) {
        if (claimed.has(i)) continue
        const text = quotes[i]!
        const id = /^\[cite:(C[A-Za-z0-9_-]{16})\] /u.exec(text)?.[1]
        if (!id || this.#states.get(topicId)?.links.has(id)) continue
        try {
          const receipt = await this.#get(topicId, id)
          if (!this.#allowed(receipt) || receipt.sourceId !== sourceId || receipt.kind === 'tool' || quoteFor(receipt) !== text) continue
          const { anchor, doc } = receipt
          const book = await this.#views.library.open(anchor.documentId, anchor.revision)
          await book.validate(anchor, signal)
          const scope = grantedUnits(receipt)
          const access = scope.length ? `allowed units: ${scope.join(', ')}` : 'quoted excerpt only'
          const example = receipt.png ? `citer_image({"doc":"${doc}"})` : scope.length ? `citer_read({"doc":"${doc}"})` : ''
          found.push({ quote: i, record: { kind: 'document', citationId: id, doc, quoteHash: textHash(text),
            hash: textHash(JSON.stringify(receipt)), bytes: Buffer.byteLength(text) },
            location: `[cite:${id}] doc="${doc}" (not the filename). ${example} ${access}`.slice(0, 300) })
        } catch (unavailableSource) { signal.throwIfAborted() /* Preserve the submitted text, not an unverified grant. */ }
      }
      return found
    },
  }

  #accept(topicId: string, event: SessionEvent) {
    const state = this.#state(topicId)
    if (event.type === 'turn/start') {
      if (state.ledger) state.ledger.active = false
      state.ledger = new TurnLedger(); state.messages.clear(); state.calls.clear()
    } else if (event.type === 'turn/end') {
      if (state.ledger) state.ledger.active = false
      state.messages.clear(); state.calls.clear()
    } else if (event.type === 'user/message') {
      const source = event.data.source
      if (source.kind === 'user') {
        const quotes = quotesOf(messageText(event.data.content))
        if (quotes.length) state.messages.set(event.data.id, quotes.map(textHash))
      } else if (source.kind === EVIDENCE_SOURCE) {
        const hashes = state.messages.get(source.messageId)
        if (!hashes) return
        for (const raw of source.records) {
          const parsed = grantSchema.safeParse(raw)
          if (!parsed.success || hashes[parsed.data.quote] !== parsed.data.quoteHash) continue
          const grant = parsed.data
          state.grants.set(grant.doc, grant); state.links.set(grant.citationId, grant.hash)
          if (state.ledger) state.ledger.bytes = Math.max(0, state.ledger.bytes - grant.bytes)
        }
        state.messages.delete(source.messageId)
      }
    } else if (event.type === 'tool/call' && /^citer_(read|find|image)$/u.test(event.data.name)) {
      state.calls.add(event.data.callId)
    } else if (event.type === 'tool/result' && state.calls.delete(event.data.message.toolCallId) && !event.data.message.isError) {
      const parsed = toolLinks.safeParse(event.data.meta)
      if (parsed.success) for (const link of parsed.data.links) state.links.set(link.citationId, link.hash)
    } else if (event.type === 'assistant/message' && state.links.size) {
      const text = messageText(event.data.message.content)
      const links = new Set<string>()
      let fence: string | undefined
      for (const line of text.split(/\r?\n/u)) {
        const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(line)?.[1]
        if (marker) {
          if (!fence) fence = marker
          else if (marker.startsWith(fence)) fence = undefined
          continue
        }
        if (fence) continue
        for (const m of line.replace(/`[^`]*`/gu, '').matchAll(/\[cite:(C[A-Za-z0-9_-]{16})\]/gu)) {
          if (links.size < 24 && state.links.has(m[1]!)) links.add(m[1]!)
        }
      }
      if (links.size) state.answers.set(event.data.message.id, [...links])
    }
  }
  readonly fold: TopicLogFold = {
    restored: (topicId, events) => { this.#states.delete(topicId); for (const event of events) this.#accept(topicId, event) },
    appended: (topicId, event) => this.#accept(topicId, event),
    released: topicId => { this.#states.delete(topicId) },
  }
}
