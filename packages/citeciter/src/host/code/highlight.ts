/** Run grammar compilation off the Host thread. No workspace path, tool context or mark crosses this boundary. */
import { Worker } from 'node:worker_threads'
import type { Highlight } from './material.ts'

const workerUrl = import.meta.url.endsWith('/highlight.ts') ? new URL('./highlight-worker.ts', import.meta.url) : new URL('./host-highlight.js', import.meta.url)
type Reply = (number[] | undefined)[] | string

/** One lazy thread per freeze or resident code source. Both callers already serialize file loads. */
export function createHighlight(warn: (message: string) => void): Highlight & { close(): Promise<void> } {
  let worker: Worker | undefined
  let disabled = false
  const close = async () => {
    const active = worker
    worker = undefined
    await active?.terminate()
  }
  const run: Highlight = async (lang, rows, signal) => {
    signal.throwIfAborted()
    if (disabled || !rows.length) return
    if (lang === 'text') { warn('Code highlighting skipped: unsupported language'); return }
    try {
      if (!worker) {
        const thread = new Worker(workerUrl, { execArgv: ['--no-addons'], resourceLimits: { maxOldGenerationSizeMb: 192 } })
        thread.on('error', () => { /* The exit listener settles a pending call without logging source text. */ })
        thread.once('exit', () => { if (worker === thread) worker = undefined })
        worker = thread
      }
      const active = worker
      const reply = Promise.withResolvers<Reply>()
      const exit = () => reply.reject(new Error('worker exited'))
      const abort = () => reply.reject(signal.reason)
      const timeout = setTimeout(() => reply.reject(new Error('worker timed out')), 10_000)
      active.once('exit', exit).once('message', reply.resolve)
      signal.addEventListener('abort', abort, { once: true })
      try {
        active.postMessage({ lang, rows: rows.map(({ text, kind, old, new: next }) => ({ text, kind, old, new: next })) })
        const runs = await reply.promise
        if (typeof runs === 'string') warn(`Code highlighting skipped: ${runs}`)
        else for (const [i, tokens] of runs.entries()) if (tokens) rows[i]!.tokens = tokens
      } finally {
        clearTimeout(timeout)
        signal.removeEventListener('abort', abort)
        active.off('exit', exit).off('message', reply.resolve)
      }
    } catch (error) {
      await close()
      signal.throwIfAborted()
      disabled = true
      warn(`Code highlighting skipped: ${error instanceof Error && error.message === 'worker timed out' ? 'worker timed out' : 'worker unavailable'}`)
    }
  }
  return Object.assign(run, { close })
}

/** One-shot highlighting for document code examples. */
export const highlight: Highlight = async (lang, rows, signal) => {
  const run = createHighlight(message => console.warn(message))
  try { await run(lang, rows, signal) } finally { await run.close() }
}
