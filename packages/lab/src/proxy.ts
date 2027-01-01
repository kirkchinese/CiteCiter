/**
 * A TCP proxy between the page and its host, so a walk can cut every open socket the way a lost network does, or make
 * the host answer late. Playwright's `context.setOffline` leaves an open WebSocket alive, which is why this exists.
 */
import net from 'node:net'

/** A running proxy. */
export interface PageProxy {
  /** Close every open connection and refuse new ones for `ms`. */
  cut(ms: number): void
  /** Deliver what the page sends on its WebSocket `ms` later, 0 to stop: every call takes that much longer, files do not. */
  slow(ms: number): void
  close(): Promise<void>
}

/**
 * Listen on `listen` and forward every connection to `target` on 127.0.0.1.
 * @param listen - proxy port.
 * @param target - host port.
 * @returns the proxy.
 */
export async function startProxy(listen: number, target: number): Promise<PageProxy> {
  const open = new Set<net.Socket>()
  let downUntil = 0
  let late = 0
  const server = net.createServer({ allowHalfOpen: true }, (client) => {
    if (Date.now() < downUntil) {
      client.destroy()
      return
    }
    const upstream = net.connect(target, '127.0.0.1')
    for (const socket of [client, upstream]) {
      open.add(socket)
      socket.on('close', () => open.delete(socket))
      // A reset on either side ends the pair; the page reconnects by itself.
      socket.on('error', (_reset: Error) => { client.destroy(); upstream.destroy() })
    }
    let webSocket = false, due = 0, timer: NodeJS.Timeout | undefined
    // What the page sent and when it is due; `undefined` is the page's end, which waits for its turn like the rest.
    const queue: { readonly at: number; readonly data: Buffer | undefined }[] = []
    const pump = (): void => {
      timer = undefined
      while (!upstream.destroyed && queue[0] !== undefined) {
        const wait = queue[0].at - Date.now()
        if (wait > 0) {
          timer = setTimeout(pump, wait)
          return
        }
        const { data } = queue.shift()!
        if (data === undefined) upstream.end()
        else if (!upstream.write(data)) client.pause()
      }
    }
    const pass = (data: Buffer | undefined): void => {
      queue.push({ at: due, data })
      if (timer === undefined) pump()
    }
    upstream.on('drain', () => { client.resume() })
    upstream.on('close', () => { clearTimeout(timer) })
    client.on('data', (data: Buffer) => {
      webSocket ||= /^upgrade: websocket/imu.test(data.toString('latin1'))
      // Never before what was sent earlier, also after `slow(0)`.
      due = Math.max(due, webSocket ? Date.now() + late : 0)
      pass(data)
    })
    client.on('end', () => { pass(undefined) })
    upstream.pipe(client)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(listen, '127.0.0.1', resolve)
  })
  return {
    cut(ms) {
      downUntil = Date.now() + ms
      for (const socket of open) socket.destroy()
    },
    slow(ms) { late = ms },
    close: () => new Promise<void>((resolve) => {
      for (const socket of open) socket.destroy()
      server.close(() => resolve())
    }),
  }
}
