/**
 * The board page (its own chunk): the chalkboard canvas drawn by the render worker, then the question seat, the
 * captions and the transport in normal flow below it, so a narrow sidebar never hides a question behind the board.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PlayerSnapshot } from '@citeciter/lecture-engine/player'
import type { TopicDraftResult, TopicQuoteSummary } from '../host-seams.ts'
import { Button, IconButton, type Portal } from '../ui/controls.tsx'
import type { BoardClient } from './board-client.ts'
import type { PlayRequest } from './index.tsx'
import { clock } from './board-model.ts'
import type { BoardSettings } from './board-settings.ts'
import css from './board-page.module.css'
import { BoardSession, type BoardView } from './session.ts'

/** Props the board tab hands the page. */
export interface BoardPageProps {
  readonly topicId: string
  readonly sourceId: string
  /** Whether the tab is the visible one of its pane. */
  readonly visible: boolean
  readonly settings: BoardSettings
  readonly playRequest: PlayRequest | undefined
  readonly client: BoardClient
  ask(sourceId: string, topicId: string, quote: string, summary: TopicQuoteSummary): Promise<TopicDraftResult>
  /** DSH's own fullscreen for the board ("class mode"). */
  readonly classMode: { readonly active: boolean; toggle(): void }
  readonly portal: Portal
  readonly t: TranslateNS<'citeciterBoard'>
}

const RATES = [0.75, 1, 1.25, 1.5, 2]

function Glyph({ d }: { readonly d: string }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.3"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  )
}

const PLAY = 'M5 3.5v9l7-4.5-7-4.5Z'
const PAUSE = 'M5.5 3.5v9M10.5 3.5v9'
const PREVIOUS = 'M4 3.5v9M12 3.5 6.5 8l5.5 4.5v-9Z'
const NEXT = 'M12 3.5v9M4 3.5 9.5 8 4 12.5v-9Z'
const ENTER_CLASS = 'M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10'
const LEAVE_CLASS = 'M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5'

/**
 * Board page.
 * @param props - the Topic, settings, board client and verbs.
 * @returns the board.
 */
export default function BoardPage(props: BoardPageProps) {
  const { client, topicId } = props
  const [session, setSession] = useState<BoardSession | null>(null)
  useEffect(() => {
    const created = new BoardSession(client, topicId)
    created.start()
    setSession(created)
    return () => {
      created.dispose()
      setSession(null)
    }
  }, [client, topicId])
  if (session === null) return <p className={css.status}>{props.t('loading')}</p>
  return <Board {...props} session={session} />
}

function Board(props: BoardPageProps & { readonly session: BoardSession }) {
  const { session, settings, t } = props
  const player = session.player
  const snapshot = useSyncExternalStore(useCallback((listener: () => void) => player.subscribe(listener), [player]), () => player.getSnapshot())
  const view = useSyncExternalStore(session.subscribe, session.getView)
  const frame = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(true)
  const [pageVisible, setPageVisible] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => { session.setVoice(settings.boardVoice) }, [session, settings.boardVoice])
  useEffect(() => { player.setRate(settings.boardSpeed) }, [player, settings.boardSpeed])
  useEffect(() => { player.setMotion(settings.boardMotion) }, [player, settings.boardMotion])
  useEffect(() => { session.setVisible(props.visible && inView && pageVisible) }, [session, props.visible, inView, pageVisible])
  useEffect(() => {
    if (props.playRequest !== undefined) session.playCall(props.playRequest.callId)
  }, [session, props.playRequest])

  // A fresh canvas per attachment: a canvas handed to a worker cannot be handed again.
  useEffect(() => {
    const box = frame.current
    if (box === null) return
    const canvas = document.createElement('canvas')
    canvas.className = css.canvas ?? ''
    canvas.setAttribute('aria-hidden', 'true')
    box.prepend(canvas)
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1)
    const rect = box.getBoundingClientRect()
    const detach = session.attach(canvas, Math.max(1, Math.round(rect.width * dpr)), Math.max(1, Math.round(rect.height * dpr)))
    const resize = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry === undefined) return
      const ratio = Math.min(2, globalThis.devicePixelRatio || 1)
      session.resize(Math.max(1, Math.round(entry.contentRect.width * ratio)), Math.max(1, Math.round(entry.contentRect.height * ratio)))
    })
    resize.observe(box)
    const intersection = new IntersectionObserver((entries) => { setInView(entries.some(entry => entry.isIntersecting)) })
    intersection.observe(box)
    const visibility = (): void => { setPageVisible(document.visibilityState === 'visible') }
    document.addEventListener('visibilitychange', visibility)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      intersection.disconnect()
      resize.disconnect()
      detach()
      canvas.remove()
    }
  }, [session])

  const playing = snapshot.state === 'playing' || snapshot.state === 'buffering'
  const waiting = snapshot.state === 'waiting-student'

  const ask = async (): Promise<void> => {
    const moment = player.moment()
    if (moment === null) return
    player.pause()
    const time = clock(moment.t)
    const beat = snapshot.beat === null ? moment.beat : String(snapshot.beat.index + 1)
    const title = t('quoteTitle', { scene: moment.sceneTitle })
    const detail = t('quoteDetail', { beat, time })
    // What was on the board then, as the render worker sees it: one bounded line with quoted text.
    const visible = await player.describe()
    const body = [moment.narration, visible].filter(part => part !== '').join('\n')
    const quote = `${title} · ${detail}\n${body}`.trim()
    const result = await props.ask(props.sourceId, props.topicId, quote, { label: t('quoteLabel', { time }), title, detail, body })
    setNotice(result.ok ? t('asked') : t('askFailed'))
  }

  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget) return
    if (event.key === ' ') { event.preventDefault(); if (waiting) session.continue(); else session.toggle() }
    else if (event.key === 'ArrowRight') { event.preventDefault(); player.next() }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); player.previous() }
  }

  const status = statusLine(view, snapshot, notice, t)
  return (
    <div className={css.root} tabIndex={0} onKeyDown={onKey} aria-label={snapshot.scene?.title ?? t('title')} data-citeciter-board={props.topicId}
      data-state={snapshot.state} data-beats={snapshot.ticks.length} data-live={snapshot.live ? 'true' : 'false'} data-connection={view.status}>
      <div ref={frame} className={css.frame}>
        {view.status === 'ready' && view.empty && <div className={css.empty}>{t('empty')}</div>}
      </div>
      {waiting && snapshot.check !== null && (
        <QuestionSeat key={`${snapshot.beat?.id ?? ''}@${Math.round(snapshot.t)}`} check={snapshot.check} done={() => { session.continue() }} t={t} />
      )}
      {settings.boardCaptions && <Caption snapshot={snapshot} />}
      {status !== null && <p className={css.status} data-tone={status.tone} role={status.tone === 'error' ? 'alert' : undefined}>{status.text}</p>}
      <div className={css.transport}>
        <IconButton label={t('previous')} portal={props.portal} tooltipSide="top" icon={<Glyph d={PREVIOUS} />} onClick={() => { player.previous() }} />
        <IconButton
          label={playing ? t('pause') : waiting ? t('continue') : snapshot.state === 'ended' ? t('replay') : t('play')}
          portal={props.portal}
          tooltipSide="top"
          icon={<Glyph d={playing ? PAUSE : PLAY} />}
          disabled={snapshot.duration <= 0}
          onClick={() => { if (waiting) session.continue(); else session.toggle() }}
        />
        <IconButton label={t('next')} portal={props.portal} tooltipSide="top" icon={<Glyph d={NEXT} />} onClick={() => { player.next() }} />
        <input
          className={css.seek}
          type="range"
          aria-label={t('seek')}
          min={0}
          max={Math.max(1, Math.round(snapshot.duration))}
          step={100}
          value={Math.round(snapshot.t)}
          aria-valuetext={`${clock(snapshot.t)} / ${clock(snapshot.duration)}`}
          onChange={(event) => { if (playing) player.pause(); player.seek(Number(event.currentTarget.value)) }}
        />
        <span className={css.time}>{clock(snapshot.t)} / {clock(snapshot.duration)}</span>
        <select className={css.speed} aria-label={t('speed')} value={String(snapshot.rate)} onChange={(event) => { player.setRate(Number(event.currentTarget.value)) }}>
          {RATES.map(rate => <option key={rate} value={String(rate)}>{rate}×</option>)}
        </select>
        <Button size="sm" className={css.ask} disabled={snapshot.beat === null} onClick={() => { void ask() }}>{t('ask')}</Button>
        <IconButton
          label={props.classMode.active ? t('classModeExit') : t('classMode')}
          portal={props.portal}
          tooltipSide="top"
          aria-pressed={props.classMode.active}
          icon={<Glyph d={props.classMode.active ? LEAVE_CLASS : ENTER_CLASS} />}
          onClick={() => { props.classMode.toggle() }}
        />
      </div>
    </div>
  )
}

/**
 * The line under the board: connection failures, a rejected step, writing, voice problems and notices.
 * @returns the text and its tone, or `null` when there is nothing to say.
 */
function statusLine(view: BoardView, snapshot: PlayerSnapshot, notice: string | null, t: TranslateNS<'citeciterBoard'>): { text: string; tone: 'info' | 'warn' | 'error' } | null {
  if (view.status === 'failed') return { text: t('failed', { message: view.failure }), tone: 'error' }
  if (view.held !== null) return { text: t('held'), tone: 'warn' }
  if (view.voiceFailure !== null) return { text: t('voiceFailed', { message: voiceReason(view.voiceFailure, t) }), tone: 'warn' }
  if (notice !== null) return { text: notice, tone: 'info' }
  if (view.writing || (snapshot.live && snapshot.state !== 'ended')) return { text: t('writing'), tone: 'info' }
  if (snapshot.state === 'ended' && snapshot.duration > 0) return { text: t('ended'), tone: 'info' }
  return null
}

/** Narration caption: the spoken part, then the rest of the sentence in a quieter tone. */
/**
 * Why narration is silent, in the student's language when the Host gave a known code.
 * @returns the reason text.
 */
function voiceReason(failure: { readonly code: string; readonly message: string }, t: TranslateNS<'citeciterBoard'>): string {
  if (failure.code === 'service-unavailable' || failure.code === 'no-service' || failure.code === 'no-provider') return t('voiceNoService')
  if (failure.code === 'sign-in-required' || failure.code === 'api-key-invalid') return t('voiceSignIn')
  if (failure.code === 'rate-limited' || failure.code === 'quota-exceeded') return t('voiceQuota')
  if (failure.code === 'disabled') return t('voiceOff')
  return failure.message
}

function Caption({ snapshot }: { readonly snapshot: PlayerSnapshot }) {
  const caption = snapshot.caption
  if (caption === null) return <p className={css.caption} aria-live="off" />
  const cut = Math.round(caption.text.length * caption.spoken)
  return (
    <p className={css.caption} aria-live="off">
      <span>{caption.text.slice(0, cut)}</span>
      <span className={css.upcoming}>{caption.text.slice(cut)}</span>
    </p>
  )
}

/** A check question below the board: choices with feedback, the hint, and Continue. */
function QuestionSeat({ check, done, t }: { readonly check: NonNullable<PlayerSnapshot['check']>; readonly done: () => void; readonly t: TranslateNS<'citeciterBoard'> }) {
  const [chosen, setChosen] = useState<number | null>(null)
  const continueRef = useRef<HTMLButtonElement>(null)
  const valid = check.answer !== undefined && check.choices !== undefined && check.answer >= 0 && check.answer < check.choices.length
  const feedback = chosen === null
    ? (check.hint === undefined ? '' : t('hint', { hint: check.hint }))
    : `${valid ? (chosen === check.answer ? t('correct') : t('wrong')) : ''}${check.explain === undefined ? '' : ` ${check.explain}`}`.trim()
  return (
    <section className={css.seat} aria-label={t('check')}>
      <span className={css.seatLabel}>{t('check')}</span>
      <p className={css.question}>{check.ask}</p>
      {check.choices !== undefined && (
        <div className={css.choices}>
          {check.choices.map((choice, i) => (
            <Button key={i} variant="outline" size="sm" className={css.choice} aria-pressed={chosen === i}
              onClick={() => { setChosen(i); continueRef.current?.focus() }}>
              {choice}
            </Button>
          ))}
        </div>
      )}
      <p className={css.feedback} aria-live="polite">{feedback}</p>
      <div className={css.seatActions}>
        <Button ref={continueRef} variant="primary" size="sm" onClick={done}>{t('continue')}</Button>
      </div>
    </section>
  )
}
