/**
 * Optional React stage (`@citeciter/lecture-engine/react`, React 19 peer): a 16:9 canvas plus captions and a transport
 * outside the scaled drawing. It receives player snapshots and callbacks only and re-renders at most at the player's
 * snapshot rate (≤10 Hz); frames are drawn by the render host. Styling uses host tokens with neutral fallbacks.
 */
import { type CSSProperties, type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import type { CheckSpec } from '../protocol/types.ts'
import type { LecturePlayer, PlayerSnapshot } from '../player/index.ts'

export interface LectureControls {
  play(): void
  pause(): void
  toggle(): void
  seek(t: number): void
  next(): void
  previous(): void
  setRate(rate: number): void
  continue(): void
}

export interface LectureLabels {
  readonly play: string
  readonly pause: string
  readonly previous: string
  readonly next: string
  readonly continue: string
  readonly ask: string
  readonly writing: string
  readonly speed: string
  readonly correct: string
  readonly wrong: string
}

const DEFAULT_LABELS: LectureLabels = { play: 'Play', pause: 'Pause', previous: 'Previous step', next: 'Next step', continue: 'Continue', ask: 'Ask about this moment', writing: 'Writing…', speed: 'Speed', correct: 'Correct', wrong: 'Not quite' }

export interface LectureStageProps {
  readonly snapshot: PlayerSnapshot
  readonly controls: LectureControls
  /** Hand the canvas to a renderer once; return a cleanup. Size is in device pixels. */
  readonly attachCanvas: (canvas: HTMLCanvasElement, width: number, height: number) => () => void
  readonly onResize?: (width: number, height: number) => void
  readonly onVisible?: (visible: boolean) => void
  readonly onAsk?: () => void
  readonly labels?: Partial<LectureLabels>
  readonly captions?: boolean
  /** Custom check card; the default offers choices with local feedback. */
  readonly renderCheck?: (check: CheckSpec, done: () => void) => ReactNode
  readonly className?: string
  readonly style?: CSSProperties
}

/** Subscribe to a player's snapshots (≤10 Hz while playing, on change otherwise). */
export function useLecturePlayer(player: LecturePlayer): PlayerSnapshot {
  return useSyncExternalStore(useCallback(listener => player.subscribe(listener), [player]), () => player.getSnapshot())
}

const clock = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const ui = {
  root: { display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, color: 'var(--dsw-alias-label-primary, #1f2430)', fontFamily: 'var(--dsw-font-family, system-ui)' } satisfies CSSProperties,
  frame: { position: 'relative', width: '100%', aspectRatio: '16 / 9', background: '#1d2b27', borderRadius: 'var(--dsw-radius-md, 12px)', overflow: 'hidden' } satisfies CSSProperties,
  canvas: { position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' } satisfies CSSProperties,
  caption: { minHeight: 'calc(2 * (24px + var(--dsh-content-font-delta, 0px)))', fontSize: 'var(--dsh-content-font-size, 14px)', lineHeight: 'calc(24px + var(--dsh-content-font-delta, 0px))', padding: '0 4px' } satisfies CSSProperties,
  bar: { display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' } satisfies CSSProperties,
  button: { height: 28, minWidth: 28, padding: '0 10px', border: 0, borderRadius: 'var(--dsw-radius-sm, 8px)', background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 13, cursor: 'pointer' } satisfies CSSProperties,
  time: { fontSize: 12, fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-secondary, #5b6170)', minWidth: 84, textAlign: 'right' } satisfies CSSProperties,
  // The question sits below the board in normal flow, so a narrow stage never clips it or covers the drawing.
  card: { maxHeight: '40vh', overflow: 'auto', padding: 12, borderRadius: 'var(--dsw-radius-lg, 16px)', border: '0.5px solid var(--dsw-alias-border-l1, #ddd)', background: 'var(--dsw-alias-bg-layer-1, #fff)', color: 'var(--dsw-alias-label-primary, #1f2430)', fontSize: 14, lineHeight: '22px', overflowWrap: 'anywhere' } satisfies CSSProperties,
}

function DefaultCheck({ check, done, labels }: { readonly check: CheckSpec; readonly done: () => void; readonly labels: LectureLabels }) {
  const chosen = useRef<number | null>(null)
  const result = useRef<HTMLDivElement>(null)
  const choose = (i: number) => {
    chosen.current = i
    if (result.current !== null) result.current.textContent = `${check.answer === undefined ? '' : i === check.answer ? labels.correct : labels.wrong}${check.explain === undefined ? '' : ` · ${check.explain}`}`
  }
  return (
    <div role="dialog" aria-label={check.ask} style={ui.card}>
      <div style={{ fontWeight: 500, marginBottom: 8 }}>{check.ask}</div>
      {check.choices !== undefined && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {check.choices.map((c, i) => <button key={i} type="button" style={{ ...ui.button, height: 'auto', minHeight: 28, whiteSpace: 'normal', textAlign: 'left', border: '0.5px solid var(--dsw-alias-border-l2, #ccc)' }} onClick={() => choose(i)}>{c}</button>)}
        </div>
      )}
      <div ref={result} aria-live="polite" style={{ minHeight: 22, marginTop: 8, color: 'var(--dsw-alias-label-secondary, #5b6170)' }} />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="button" style={ui.button} onClick={done}>{labels.continue}</button></div>
    </div>
  )
}

export function LectureStage(props: LectureStageProps) {
  const { snapshot: s, controls } = props
  const labels = { ...DEFAULT_LABELS, ...props.labels }
  const frame = useRef<HTMLDivElement>(null)
  const { attachCanvas, onResize, onVisible } = props

  // The canvas is created per attachment: a canvas handed to a worker (transferControlToOffscreen) cannot be reused.
  useEffect(() => {
    const box = frame.current
    if (box === null) return
    const el = document.createElement('canvas')
    Object.assign(el.style, ui.canvas)
    el.setAttribute('aria-hidden', 'true')
    box.prepend(el)
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1)
    const rect = box.getBoundingClientRect()
    const detach = attachCanvas(el, Math.max(1, Math.round(rect.width * dpr)), Math.max(1, Math.round(rect.height * dpr)))
    return () => { detach(); el.remove() }
  }, [attachCanvas])

  useEffect(() => {
    const box = frame.current
    if (box === null) return
    const resize = new ResizeObserver(entries => {
      const entry = entries[0]
      if (entry === undefined) return
      const dpr = Math.min(2, globalThis.devicePixelRatio || 1)
      onResize?.(Math.max(1, Math.round(entry.contentRect.width * dpr)), Math.max(1, Math.round(entry.contentRect.height * dpr)))
    })
    resize.observe(box)
    let inView = true
    const report = () => onVisible?.(inView && document.visibilityState === 'visible')
    const io = new IntersectionObserver(entries => { inView = entries.some(e => e.isIntersecting); report() })
    io.observe(box)
    document.addEventListener('visibilitychange', report)
    return () => { resize.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', report) }
  }, [onResize, onVisible])

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key === ' ') { event.preventDefault(); if (s.state === 'waiting-student') controls.continue(); else controls.toggle() }
    else if (event.key === 'ArrowRight') { event.preventDefault(); controls.next() }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); controls.previous() }
    else if (event.key === 'Home') { event.preventDefault(); controls.seek(0) }
    else if (event.key === 'End') { event.preventDefault(); controls.seek(s.duration) }
    else if ((event.key === 'a' || event.key === 'A') && props.onAsk !== undefined) { event.preventDefault(); props.onAsk() }
  }

  const playing = s.state === 'playing' || s.state === 'buffering'
  const step = s.beat === null ? '' : `${s.beat.index + 1}/${s.beat.count}${s.beat.chapter === undefined ? '' : ` · ${s.beat.chapter}`}`
  return (
    <div className={props.className} style={{ ...ui.root, ...props.style }} tabIndex={0} onKeyDown={onKey} aria-label={s.scene?.title}>
      <div ref={frame} style={ui.frame}>
        <div role="img" aria-label={s.caption?.text ?? s.scene?.title ?? ''} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
      </div>
      {s.state === 'waiting-student' && s.check !== null && (props.renderCheck?.(s.check, () => controls.continue()) ?? <DefaultCheck check={s.check} done={() => controls.continue()} labels={labels} />)}
      {props.captions !== false && (
        <div style={ui.caption} aria-live="off">
          {s.caption === null ? (s.state === 'waiting-teacher' ? labels.writing : '') : (() => {
            const cut = Math.round(s.caption.text.length * s.caption.spoken)
            return <><span>{s.caption.text.slice(0, cut)}</span><span style={{ color: 'var(--dsw-alias-label-tertiary, #8a8f98)' }}>{s.caption.text.slice(cut)}</span></>
          })()}
        </div>
      )}
      <div style={ui.bar}>
        <button type="button" style={ui.button} aria-label={labels.previous} onClick={() => controls.previous()}>‹</button>
        <button type="button" style={ui.button} aria-label={playing ? labels.pause : s.state === 'waiting-student' ? labels.continue : labels.play} onClick={() => s.state === 'waiting-student' ? controls.continue() : controls.toggle()}>{playing ? '❚❚' : '▶'}</button>
        <button type="button" style={ui.button} aria-label={labels.next} onClick={() => controls.next()}>›</button>
        <input type="range" aria-label={s.scene?.title ?? 'lecture'} min={0} max={Math.max(1, Math.round(s.duration))} step={100} value={Math.round(s.t)} style={{ flex: '1 1 160px', minWidth: 120 }}
          aria-valuetext={`${clock(s.t)} / ${clock(s.duration)} ${step}`} onChange={event => { if (playing) controls.pause(); controls.seek(Number(event.currentTarget.value)) }} />
        <span style={ui.time}>{clock(s.t)} / {clock(s.duration)}</span>
        <span style={{ ...ui.time, minWidth: 0 }}>{s.live && s.state !== 'ended' ? labels.writing : step}</span>
        <select aria-label={labels.speed} value={String(s.rate)} onChange={e => controls.setRate(Number(e.currentTarget.value))} style={{ ...ui.button, padding: '0 4px' }}>
          {[0.75, 1, 1.25, 1.5, 2].map(r => <option key={r} value={String(r)}>{r}×</option>)}
        </select>
        {props.onAsk !== undefined && <button type="button" style={ui.button} onClick={() => props.onAsk?.()}>{labels.ask}</button>}
      </div>
    </div>
  )
}
