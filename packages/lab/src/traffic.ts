/**
 * Network budget checks over the Chrome DevTools Protocol: every HTTP request and WebSocket frame of a page, grouped
 * by named phases, so a scenario can assert that an idle page sends and receives nothing.
 */
import type { BrowserContext, CDPSession, Page } from 'playwright-core'

/** One recorded network event. */
export interface TrafficEvent {
  readonly at: number
  readonly phase: string
  readonly kind: 'http' | 'ws-sent' | 'ws-received'
  readonly size: number
  /** First 300 characters, with URL tokens removed. */
  readonly head: string
}

const TOKEN = /token=[^&\s"]+/gu

/** Records a page's traffic from before its first navigation. */
export class TrafficRecorder {
  readonly events: TrafficEvent[] = []
  readonly sockets: string[] = []
  readonly session: CDPSession
  #phase = 'boot'

  private constructor(session: CDPSession) {
    this.session = session
  }

  /**
   * Attach to a page before it navigates.
   * @param context - browser context.
   * @param page - page to record.
   * @returns the recorder.
   */
  static async attach(context: BrowserContext, page: Page): Promise<TrafficRecorder> {
    const session = await context.newCDPSession(page)
    await session.send('Network.enable')
    const recorder = new TrafficRecorder(session)
    session.on('Network.webSocketCreated', (event) => { recorder.sockets.push(event.url.replace(TOKEN, 'token=…')) })
    session.on('Network.webSocketFrameSent', (event) => { recorder.#record('ws-sent', event.response.payloadData) })
    session.on('Network.webSocketFrameReceived', (event) => { recorder.#record('ws-received', event.response.payloadData) })
    session.on('Network.requestWillBeSent', (event) => { recorder.#record('http', `${event.request.method} ${event.request.url}`) })
    return recorder
  }

  /**
   * Start a named phase; later events belong to it.
   * @param name - phase name.
   */
  phase(name: string): void {
    this.#phase = name
  }

  /**
   * Events of one phase.
   * @param name - phase name.
   * @returns the events in arrival order.
   */
  of(name: string): TrafficEvent[] {
    return this.events.filter(event => event.phase === name)
  }

  /**
   * Count events of a phase by kind and normalized head, for reports.
   * @param name - phase name.
   * @returns counts keyed by `<kind> <head>`.
   */
  summary(name: string): Record<string, number> {
    const counts: Record<string, number> = {}
    for (const event of this.of(name)) {
      const key = `${event.kind} ${event.head.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gu, '<uuid>').replace(/\d+/gu, '#').slice(0, 120)}`
      counts[key] = (counts[key] ?? 0) + 1
    }
    return counts
  }

  #record(kind: TrafficEvent['kind'], payload: string): void {
    this.events.push({ at: Date.now(), phase: this.#phase, kind, size: payload.length, head: payload.slice(0, 300).replace(TOKEN, 'token=…') })
  }
}

/**
 * Measure an idle window: the page must send and receive nothing.
 * @param page - lab page.
 * @param recorder - its traffic recorder.
 * @param ms - window length.
 * @returns the events seen in the window (empty when the budget holds).
 */
export async function idleWindow(page: Page, recorder: TrafficRecorder, ms: number): Promise<TrafficEvent[]> {
  const phase = `idle-${String(Date.now())}`
  recorder.phase(phase)
  await page.waitForTimeout(ms)
  recorder.phase('after-idle')
  return recorder.of(phase)
}
