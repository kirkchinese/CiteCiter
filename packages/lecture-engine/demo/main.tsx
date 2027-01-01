/**
 * Demo: plays the sample lectures through the real pipeline (validator → pinned meta → player → render host in a
 * Blob-URL worker). Query parameters: lecture, mode (worker|inline), theme (chalk|white), motion (full|reduced).
 * `window.__lecture` exposes hooks for the Playwright checks in .work/e2e.
 */
import { StrictMode, useCallback, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import workerSource from '../dist/lecture-worker.js?raw'
import { EMPTY_LECTURE, acceptCall, renderCallResult, type LectureState } from '../src/index.ts'
import { mathJaxProvider } from '../src/math/mathjax.ts'
import { type FeedCall, LecturePlayer } from '../src/player/index.ts'
import { type RendererChannel, createRenderer } from '../src/worker/client.ts'
import { LectureStage, useLecturePlayer } from '../src/react/index.tsx'
import { LECTURES } from './lectures/index.ts'

const params = new URLSearchParams(location.search)
const mode = params.get('mode') === 'inline' ? 'inline' : 'worker'
const theme = params.get('theme') === 'white' ? 'white' : 'chalk'
const motion = params.get('motion') === 'reduced' ? 'reduced' : 'full'

function prepare(name: string): { readonly calls: FeedCall[]; readonly report: string } {
  const math = mathJaxProvider()
  let state: LectureState = EMPTY_LECTURE
  const calls: FeedCall[] = []
  const report: string[] = []
  ;(LECTURES[name] ?? []).forEach((args, i) => {
    const outcome = acceptCall(state, args, { math })
    state = outcome.state
    report.push(renderCallResult(outcome))
    calls.push({ callId: `${name}-${i}`, args, meta: outcome.meta })
  })
  return { calls, report: report.join('\n') }
}

interface DemoHooks {
  player: LecturePlayer
  channel: RendererChannel | null
  ready: Promise<void>
  report: string
}

declare global {
  interface Window { __lecture?: DemoHooks }
}

function App() {
  const [name, setName] = useState(params.get('lecture') ?? 'pythagoras')
  const player = useMemo(() => new LecturePlayer(), [])
  const snapshot = useLecturePlayer(player)
  const [info, setInfo] = useState('')
  const prepared = useMemo(() => prepare(name), [name])
  const [channel, setChannel] = useState<RendererChannel | null>(null)

  useEffect(() => { player.setMotion(motion) }, [player])
  useEffect(() => { player.load(prepared.calls) }, [player, prepared])

  const ready = useMemo(() => Promise.withResolvers<void>(), [])
  useEffect(() => {
    window.__lecture = { player, channel, ready: ready.promise, report: prepared.report }
  }, [player, channel, ready, prepared])

  const attachCanvas = useCallback((canvas: HTMLCanvasElement, width: number, height: number) => {
    let disposed = false
    let current: RendererChannel | null = null
    void createRenderer({ canvas, width, height, theme, motion, workerSource, loadMath: async () => mathJaxProvider(), prefer: mode }).then(ch => {
      if (disposed) { ch.dispose(); return }
      current = ch
      player.attach(ch)
      setChannel(ch)
      setInfo(`${ch.mode} · math ${ch.ready.mathMs.toFixed(0)} ms · font ${ch.ready.fontMs.toFixed(0)} ms · CJK ${ch.ready.cjkFont}`)
      ready.resolve()
    })
    return () => { disposed = true; current?.dispose() }
  }, [player, ready])

  const onResize = useCallback((width: number, height: number) => { channel?.send({ type: 'resize', width, height }) }, [channel])
  const onVisible = useCallback((visible: boolean) => { player.setVisible(visible) }, [player])

  return (
    <main>
      <header>
        {Object.keys(LECTURES).map(key => (
          <button key={key} type="button" aria-pressed={key === name} onClick={() => { const url = new URL(location.href); url.searchParams.set('lecture', key); history.replaceState(null, '', url); setName(key) }}>{key}</button>
        ))}
        <span className="meta">{info}</span>
      </header>
      <LectureStage snapshot={snapshot} controls={player} attachCanvas={attachCanvas} onResize={onResize} onVisible={onVisible} onAsk={() => { const m = player.moment(); if (m !== null) setInfo(`moment: ${m.sceneTitle} ${m.beat} ${(m.t / 1000).toFixed(1)} s`) }} />
      <pre className="meta" style={{ whiteSpace: 'pre-wrap' }}>{prepared.report}</pre>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
