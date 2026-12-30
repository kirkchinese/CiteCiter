/** A single, revocable browser view of one lecture. No DSH transport, cookies or filesystem routes. */
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { parseBeat, type ResolvedBeat } from '@citeciter/lecture-engine'
import type { LectureFrame, ScreenEnd, ScreenOptions, SpeakFrame, WireFeedCall } from '../../shared/board.ts'
import type { TopicLecture } from './lecture.ts'

export interface ScreenTimeouts { ticketMs: number; graceMs: number }

interface ScreenSource {
  readonly lecture: TopicLecture
  readonly options: ScreenOptions
  enabled(): boolean
  speak(text: string, peer: string, signal: AbortSignal): AsyncIterable<SpeakFrame>
  release(expired: boolean): void
}

const token = (): string => randomBytes(32).toString('base64url')
const HTML = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Citer</title><link rel="icon" href="data:,"><link rel="stylesheet" href="/board.css"><script type="module" src="/board.js"></script></head><body><main id="board"></main></body></html>'
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; worker-src blob:; connect-src 'self'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"

/** The model's rejected suffix and unrelated top-level arguments are not part of the visible lecture. */
function accepted({ callId, turn, args, meta }: WireFeedCall): WireFeedCall {
  const beats = Array.isArray(args['beats']) ? args['beats'].slice(0, Number(meta['accepted'])).map(raw => {
    const parsed = parseBeat(raw, 'beat', true)
    if ('issue' in parsed) throw new Error('Invalid committed beat')
    return parsed.beat
  }) : []
  const pins = (meta['beats'] as ResolvedBeat[]).map(({ warnings: _warnings, ...pin }) => pin)
  return { callId, turn, args: { scene: args['scene'], replaceFrom: meta['replaceFrom'], beats }, meta: { ...meta, beats: pins } }
}

/** v4 batches were open records. Export the coordinates, styles and supported content, never a raw record. */
function legacyProjection(calls: Extract<LectureFrame, { type: 'baseline' }>['legacy']) {
  const kinds = new Map<string, string>()
  const visible = new Set(['text', 'markdown', 'math', 'table', 'svg', 'code', 'image'])
  return calls.map(({ callId, args }) => {
    const ops = (args as { ops?: unknown } | null)?.ops
    const clean: object[] = []
    if (Array.isArray(ops)) for (const raw of ops) {
      if (!raw || typeof raw !== 'object') continue
      const { op, id } = raw
      if (op === 'clear') { kinds.clear(); clean.push({ op }); continue }
      if (op === 'remove' || op === 'focus') {
        if (op === 'remove') kinds.delete(id)
        clean.push({ op, id: typeof id === 'string' ? id : undefined })
        continue
      }
      const bounds = Object.fromEntries(['x', 'y', 'w', 'h'].filter(key => Number.isFinite(raw[key])).map(key => [key, raw[key]]))
      if (op === 'clear_region') { clean.push({ op, ...bounds }); continue }
      if (typeof id !== 'string' || (op !== 'set' && op !== 'update')) continue
      if (op === 'set') kinds.set(id, typeof raw.kind === 'string' ? raw.kind : 'text')
      const kind = kinds.get(id)
      if (kind === undefined) continue
      const content = visible.has(kind) && typeof raw.content === 'string' && (kind !== 'image' || raw.content.startsWith('data:image/')) ? raw.content : undefined
      const style = { color: typeof raw.style?.color === 'string' ? raw.style.color : undefined, fontSize: typeof raw.style?.fontSize === 'string' ? raw.style.fontSize : undefined }
      clean.push({ op, id, ...bounds, kind: op === 'set' ? kind : undefined, content, style })
    }
    return { callId, args: { ops: clean } }
  })
}

function viewingFrame(frame: LectureFrame): LectureFrame | undefined {
  if (frame.type === 'screen' || frame.type === 'capture') return undefined
  if (frame.type === 'commit') return { type: 'commit', call: accepted(frame.call) }
  if (frame.type === 'held') return { ...frame, reason: '' }
  if (frame.type !== 'baseline') return frame
  const legacy = legacyProjection(frame.legacy)
  return { type: 'baseline', calls: frame.calls.map(accepted), legacy, live: frame.live, writing: frame.writing, speaker: frame.speaker,
    ...(frame.material ? { material: frame.material } : {}), ...(frame.preview ? { preview: frame.preview } : {}) }
}

function reject(res: ServerResponse, status = 403): void { res.writeHead(status, { Connection: 'close' }).end() }

/** Wait for a slow browser instead of queuing the entire stream on its socket. */
async function send(res: ServerResponse, frame: LectureFrame | SpeakFrame, signal: AbortSignal): Promise<void> {
  if (!res.write(`${JSON.stringify(frame)}\n`)) await once(res, 'drain', { signal })
}

export class BoardScreen {
  readonly #source: ScreenSource
  readonly #timeouts: ScreenTimeouts
  readonly #server = createServer({ requestTimeout: 10_000, headersTimeout: 5_000, maxHeaderSize: 8192 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Security-Policy', CSP)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Referrer-Policy', 'no-referrer')
    void this.#route(req, res).catch((_disconnectedOrMissingAsset: unknown) => {
      if (res.headersSent) res.destroy()
      else reject(res, 500)
    })
  })
  #ticket: string | undefined = token()
  #session: string | undefined
  #client: { peer: string; res: ServerResponse; stop: AbortController } | undefined
  #timer: ReturnType<typeof setTimeout> | undefined
  #host = ''
  #closed = false
  readonly #lifetime = new AbortController()

  constructor(source: ScreenSource, timeouts: ScreenTimeouts = { ticketMs: 15_000, graceMs: 30_000 }) {
    this.#source = source
    this.#timeouts = timeouts
    this.#server.maxConnections = 16
  }

  async listen(): Promise<string> {
    const server = this.#server
    // Replacement can close this server before Node emits listening. Reject the superseded launch instead of hanging.
    const signal = this.#lifetime.signal
    server.listen({ port: 0, host: '127.0.0.1', signal })
    await once(server, 'listening', { signal })
    const address = server.address()
    if (this.#closed || !address || typeof address === 'string') { server.close(); throw new Error('Board closed') }
    this.#host = `127.0.0.1:${address.port}`
    this.#timer = setTimeout(() => this.close('closed', true), this.#timeouts.ticketMs)
    return `http://${this.#host}/#${this.#ticket}`
  }

  async #route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const origin = `http://${this.#host}`
    if (this.#closed || req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== this.#host || req.headersDistinct.host?.length !== 1
      || (req.headers.origin !== undefined && req.headers.origin !== origin)) return reject(res)
    if (req.method === 'GET') {
      if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(HTML); return }
      if (req.url !== '/board.js' && req.url !== '/board.css') return reject(res, 404)
      const script = req.url === '/board.js'
      const file = new URL(script ? './board-screen.js' : './assets/board-screen.css', import.meta.url)
      const content = await readFile(file)
      res.writeHead(200, { 'Content-Type': script ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8' }).end(content)
      return
    }
    if (req.method !== 'POST' || req.headers.origin !== origin || req.headersDistinct.origin?.length !== 1
      || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return reject(res)
    if (!['/watch', '/claim', '/mute', '/speak', '/file'].includes(req.url ?? '')) return reject(res, 404)
    const limit = req.url === '/speak' ? 1600 : req.url === '/file' ? 5 : 0
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] ?? 0) > limit) return reject(res, 413)
    const secret = /^Bearer ([-\w]{43})$/u.exec(req.headers.authorization ?? '')?.[1]
    if (!secret || req.headersDistinct.authorization?.length !== 1) return reject(res)
    if (req.url === '/watch') {
      if (this.#client || (this.#ticket !== secret && this.#session !== secret)) return reject(res)
      return this.#watch(res)
    }
    const client = this.#client
    if (!client || this.#session !== secret) return reject(res)
    const source = this.#source
    if (req.url === '/file') {
      let key = ''
      req.setEncoding('utf8')
      for await (const chunk of req) key += String(chunk)
      if (client !== this.#client || !/^f\d{1,4}$/u.test(key)) return reject(res, 404)
      const value = await source.lecture.file(key).catch(() => undefined)
      if (!value || client !== this.#client || value.file !== key) return reject(res, 404)
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(value))
      return
    }
    if (req.url === '/mute') {
      source.lecture.releaseVoice(client.peer)
      res.writeHead(204).end()
      return
    }
    if (!source.enabled()) return reject(res, 409)
    if (req.url === '/claim') {
      if (!source.lecture.claimVoice(client.peer)) return reject(res)
      res.writeHead(204).end()
      return
    }
    let text = ''
    req.setEncoding('utf8')
    for await (const chunk of req) { text += String(chunk); if (text.length > 400) return reject(res, 413) }
    if (client !== this.#client || !text || !source.lecture.says(text) || source.lecture.speaker(client.peer) !== 'here') return reject(res)
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, client.stop.signal])
    res.once('close', () => controller.abort())
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
    for await (const frame of source.speak(text, client.peer, signal)) {
      if (signal.aborted) break
      // A provider's raw error can include local details. Return only the stable diagnostic code.
      await send(res, frame.type === 'failed' ? { ...frame, message: 'Speech unavailable' } : frame, signal)
    }
    res.end()
  }

  async #watch(res: ServerResponse): Promise<void> {
    // Exchange synchronously, before the first await. A reload rotates the session as well.
    clearTimeout(this.#timer)
    this.#ticket = undefined
    this.#session = token()
    const client = { peer: `browser:${token()}`, res, stop: new AbortController() }
    this.#client = client
    const { lecture, options } = this.#source
    res.once('close', () => {
      if (this.#client !== client || this.#closed) return
      this.#client = undefined
      client.stop.abort()
      lecture.screen('disconnected')
      this.#timer = setTimeout(() => this.close('closed'), this.#timeouts.graceMs)
    })
    lecture.screen('connected')
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'X-Citer-Session': this.#session,
      'X-Citer-Options': Buffer.from(JSON.stringify(options)).toString('base64') })
    for await (const frame of lecture.follow(client.stop.signal, client.peer, true)) {
      if (client.stop.signal.aborted) break
      const payload = viewingFrame(frame)
      if (payload) await send(res, payload, client.stop.signal)
    }
    if (!res.writableEnded) res.end()
  }

  /** Invalidate both credentials immediately, and let a listening page explain why it lost access. */
  close(reason: ScreenEnd, expired = false): void {
    if (this.#closed) return
    this.#closed = true
    this.#lifetime.abort()
    clearTimeout(this.#timer)
    this.#session = this.#ticket = undefined
    const client = this.#client
    this.#client = undefined
    client?.stop.abort()
    client?.res.end(`${JSON.stringify({ type: 'end', reason })}\n`)
    this.#server.close()
    this.#server.closeAllConnections()
    this.#source.release(expired)
  }
}
