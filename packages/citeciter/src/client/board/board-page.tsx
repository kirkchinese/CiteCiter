/**
 * The board page (its own chunk): the chalkboard canvas drawn by the render worker, then the question seat, the
 * captions and the transport in normal flow below it, so a narrow sidebar never hides a question behind the board.
 */
import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { codeOutline, parseRich, plainMath, type MathLayout } from '@citeciter/lecture-engine'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { LecturePlayer, PlayerSnapshot } from '@citeciter/lecture-engine/player'
import type { CiterClientHost, TopicDraftResult, TopicQuoteSummary } from '../host-seams.ts'
import { lazy, Suspense, type ComponentType } from 'react'
import type { CodeActions, CodeSurfaceProps, CodeMoment } from '../code/contract.ts'
import { lineLabel } from '../code/location.ts'
import { Button, IconButton, TextInput, Tooltip, type Portal } from '../ui/controls.tsx'
import { CLOSING, OPENING, touching } from '../ui/glue.ts'
import type { BoardClient } from './board-client.ts'
import type { PlayRequest } from './index.tsx'
import { BOARD_SPEEDS, clock, readingTime, sceneNames, sceneTitle } from './board-model.ts'
import type { BoardSettings } from './board-settings.ts'
import { fitChoices } from './choices.ts'
import css from './board-page.module.css'
import { BoardSession, type BoardView } from './session.ts'
export { dictionaries } from './page-locale.ts'
export { dictionaries as codeDictionaries } from '../code/locale.ts'

const Editor = memo(lazy(() => import('../code/editor.tsx')))
const Parts = memo(lazy(() => import('../code/parts.tsx')))

/** Props the board tab hands the page. */
export interface BoardPageProps {
  readonly SaveNote?: ComponentType<{ topicId: string }> | undefined
  readonly tCode?: TranslateNS<'citeciterCode'>
  readonly openFile?: CiterClientHost['openFile']
  readonly openReason?: CiterClientHost['openReason']
  readonly sendBack?: CiterClientHost['sendBack']
  readonly topicId: string
  readonly topicTitle?: string | undefined
  readonly sourceId: string
  /** Whether the tab is the visible one of its pane. */
  readonly visible: boolean
  readonly settings: BoardSettings
  readonly playRequest: PlayRequest | undefined
  readonly client: BoardClient
  scene(topicId: string, title: string | undefined): void
  readonly expand: (() => void) | undefined
  ask?(sourceId: string, topicId: string, quote: string, summary: TopicQuoteSummary): Promise<TopicDraftResult>
  /** A standalone view has captions and local playback, never a composer or answer submission. */
  readonly viewer?: { toggleCaptions(): void }
  /** DSH's own fullscreen for the board ("class mode"). `entered`: Citer made it large, so Esc puts it back. */
  readonly classMode: { readonly active: boolean; readonly entered?: boolean; toggle(): void }
  readonly portal: Portal
  readonly t: TranslateNS<'citeciterBoard' | 'citeciterBoardPage'>
}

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
const OPEN_BROWSER = 'M7 3H3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V9M9 2h5v5M14 2 7 9'
const SPEAKER = 'M2 6h2.5L8 3v10l-3.5-3H2Z'
const VOICE_ICONS = {
  off: `${SPEAKER} M10.5 6.5l3 3m0-3-3 3`,
  elsewhere: `${SPEAKER} M10 5h4v6h-4Z`,
  on: `${SPEAKER} M10.5 6a3 3 0 0 1 0 4M12.5 4a6 6 0 0 1 0 8`,
  preparing: `${SPEAKER} M10 8h.1m2 0h.1m2 0h.1`,
  blocked: `${SPEAKER} M11 6v4m2.5-4v4`,
  failed: `${SPEAKER} M12 4v4.5m0 2.5v.1`,
}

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
  return <RenderSession.Provider value={session}><Board {...props} session={session} /></RenderSession.Provider>
}

const RenderSession = createContext<BoardSession | null>(null)

/** Never insert generated markup: the worker returns glyph paths and positions, React renders only these tags. */
function Formula({ tex }: { tex: string }) {
  const session = useContext(RenderSession)
  const [layout, setLayout] = useState<MathLayout | null>(null)
  useEffect(() => session?.formula(tex, setLayout), [session, tex])
  const label = plainMath(tex)
  if (!layout?.width || !layout.glyphs.length) return <>{label}</>
  const height = layout.ascent + layout.descent
  return <svg role="img" aria-label={label} viewBox={`0 ${-layout.ascent} ${layout.width} ${height}`}
    style={{ width: `${layout.width}em`, height: `${height}em`, verticalAlign: `${-layout.descent}em`, maxWidth: '100%' }} fill="currentColor">
    {layout.glyphs.map((g, i) => g.d ? <path key={i} d={g.d} /> : g.text && <text key={i} x={g.box[0] + g.box[2] / 2} y={g.text.y} fontSize={g.text.size}
      textAnchor="middle" fontWeight={g.text.bold ? 'bold' : undefined}>{g.text.value}</text>)}
  </svg>
}

function Rich({ text }: { text: string }) {
  return <>{parseRich(text).lines.map((line, i) => <span key={i}>{i > 0 && <br />}{richLine(line)}</span>)}</>
}

type RichLine = ReturnType<typeof parseRich>['lines'][number]

/** A formula is an atomic box a line may break after; punctuation touching it shares one no-wrap group with it. */
function richLine(line: RichLine): ReactNode[] {
  const head = line.map(() => 0), tail = line.map(() => 0)
  line.forEach((segment, j) => {
    if (segment.t !== 'math') return
    const before = line[j - 1], after = line[j + 1]
    if (before?.t === 'text') tail[j - 1] = touching(before.s, OPENING, true)
    if (after?.t === 'text') head[j + 1] = touching(after.s, CLOSING, false)
  })
  const piece = (j: number, from: number, to: number, key: string): ReactNode => {
    const segment = line[j]
    if (segment?.t !== 'text' || from >= to) return null
    const s = segment.s.slice(from, to)
    return segment.bold ? <strong key={key}>{s}</strong> : s
  }
  return line.map((segment, j) => {
    if (segment.t === 'text') return piece(j, head[j]!, segment.s.length - tail[j]!, `${j}`)
    const formula = <Formula key={`${j}:${segment.tex}`} tex={segment.tex} />
    const before = tail[j - 1] ?? 0, after = head[j + 1] ?? 0
    if (!before && !after) return formula
    const prev = line[j - 1]
    return <span key={`${j}:${segment.tex}`} className={css.glue}>
      {piece(j - 1, prev?.t === 'text' ? prev.s.length - before : 0, prev?.t === 'text' ? prev.s.length : 0, 'before')}
      <Formula tex={segment.tex} />{piece(j + 1, 0, after, 'after')}</span>
  })
}

/** Text as it reads with its formulas written out. */
const plain = (text: string): string => text.replace(/\$([^$]+)\$/gu, (_, tex: string) => plainMath(tex))

/** Animate only a change of seats, never each resize or karaoke tick. The canvas takes the remaining height. */
function Seat({ kind, motion, children }: { kind: string; motion: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const height = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    const el = ref.current
    if (el === null) return
    const before = height.current
    const after = el.offsetHeight
    height.current = after
    const observer = new ResizeObserver(() => { height.current = el.offsetHeight })
    observer.observe(el)
    const animation = motion && before !== undefined && before !== after && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? el.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: 200, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }) : null
    return () => { observer.disconnect(); animation?.cancel() }
  }, [kind, motion])
  return <div className={css.seatSlot} ref={ref}>{children}</div>
}

function Board(props: BoardPageProps & { readonly session: BoardSession }) {
  const { session, settings, t } = props
  const player = session.player
  const snapshot = useSyncExternalStore(useCallback((listener: () => void) => player.subscribe(listener), [player]), () => player.getSnapshot())
  const view = useSyncExternalStore(session.subscribe, session.getView)
  const frame = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(true)
  const [pageVisible, setPageVisible] = useState(() => document.visibilityState === 'visible')
  const [notice, setNotice] = useState<string | null>(null)
  const [billing, setBilling] = useState(false)
  const [acknowledged, setAcknowledged] = useState(settings.boardVoice)
  const [saving, setSaving] = useState(false)
  const [savingSpeed, setSavingSpeed] = useState(false)
  const changeSpeed = async (rate: number) => {
    if (props.viewer) { player.setRate(rate); return }
    if (savingSpeed) return
    setSavingSpeed(true)
    const accepted = await props.client.speed?.(rate).catch((_writeFailed: unknown) => false)
    if (accepted) player.setRate(rate)
    else setNotice(t('speedFailed'))
    setSavingSpeed(false)
  }
  const [opening, setOpening] = useState(false)
  const [feedback, setFeedback] = useState<{ text: string; start: number; end: number; beat: number | undefined; correct: boolean | undefined } | null>(null)
  const board = useRef<HTMLDivElement>(null)
  const timeline = player.timeline()
  const fallback = t('untitled')
  const names = useMemo(() => sceneNames(timeline.scenes, fallback), [timeline.scenes, fallback])
  const { material } = view
  const [mode, setMode] = useState(settings.codeView)
  const [switching, setSwitching] = useState(false)
  useEffect(() => setMode(settings.codeView), [settings.codeView])
  const changeView = async (next: BoardSettings['codeView']) => {
    if (next === mode || switching) return
    setMode(next)
    if (props.viewer) return
    setSwitching(true)
    if (!await props.client.codeView?.(next).catch(() => false)) { setMode(settings.codeView); setNotice(t('viewFailed')) }
    setSwitching(false)
  }
  const outline = useMemo(() => {
    if (view.preview && !timeline.scenes.length) {
      const { title, before, after, plan } = view.preview
      return codeOutline([{ spec: { title, code: { kind: 'overview', before, after, plan } }, beats: [] }], true)
    }
    return codeOutline(timeline.scenes, !!timeline.scenes.at(-1)?.beats.some(b => b.provisional))
  }, [timeline.scenes, view.preview])
  const beatIndex = snapshot.beat?.index
  const moment = useMemo<CodeMoment | null>(() => {
    if (beatIndex === undefined) return null
    const beat = timeline.beats[beatIndex]
    if (!beat) return null
    const part = outline.parts.findIndex(p => p.scene === beat.scene)
    if (part < 0) return null
    return { part, beat: beatIndex, text: beat.info.text, shot: timeline.scenes[beat.scene]?.beats[beat.local]?.spec.code }
  }, [beatIndex, outline, timeline])
  const active = moment && outline.parts[moment.part]
  const lectureTitle = props.topicTitle ?? outline.parts.find(p => p.kind === 'overview')?.title ?? props.tCode?.('changes')
  const file = moment?.shot && material?.files.find(f => f.key === moment.shot?.file)
  const locationRange = moment?.shot?.look ?? moment?.shot
  const line = locationRange?.from
  const old = file?.status === 'deleted' || locationRange?.side === 'old'
  const path = old ? file?.from ?? file?.path : file?.path
  const { ask: askDraft, openFile, openReason, sendBack, sourceId, topicId, tCode } = props
  const locationLabel = path && line ? `${path.split(/[/\\]/u).at(-1)}:${lineLabel(tCode, old, line, locationRange.to)}` : undefined
  const actions = useMemo<CodeActions>(() => ({
    seekPart(index) {
      const scene = outline.parts[index]?.scene
      if (scene === undefined) return
      player.pause()
      player.seek(timeline.sceneStart[scene]!)
    },
    ...(openFile ? { openFile(path, line) { player.pause(); openFile(sourceId, path, line) } } : {}),
    ...(openReason ? { openReason(seq) { player.pause(); void openReason(sourceId, seq).catch(() => setNotice(t('backFailed'))) } } : {}),
    ...(askDraft ? { ask({ path, line, to, code, side }) {
      player.pause()
      const detail = lineLabel(tCode, side === 'old', line, to)
      const label = `${path}:${detail}`
      void askDraft(sourceId, topicId, `${label}\n${code}`, { label, title: path, detail, body: code })
        .then(result => setNotice(result.ok ? t('asked') : t('askFailed')), () => setNotice(t('askFailed')))
    } } : {}),
    ...(sendBack ? { sendBack() {
      player.pause()
      const text = [outline.overview && `${outline.overview.before} → ${outline.overview.after}`,
        ...outline.parts.flatMap(p => {
          if (p.kind !== 'change' || p.scene === undefined) return []
          const note = timeline.scenes[p.scene]?.beats.findLast(b => b.spec.code?.note)?.spec.code?.note
          return [`${p.n}. ${p.title}${note ? ` · ${note}` : ''}`]
        }), ...outline.effects.map(e => `${tCode?.(e.verdict)} · ${e.path}:${e.line} · ${e.text}`)].filter(Boolean).join('\n')
      void sendBack(topicId, text || outline.parts[0]?.title || fallback).catch(() => setNotice(t('backFailed')))
    } } : {}),
  }), [player, outline, timeline, openFile, openReason, askDraft, sendBack, sourceId, topicId, tCode, t, fallback])
  const code: CodeSurfaceProps | null = material && tCode && outline.parts.length ? { material, moment, outline, actions, t: tCode } : null
  const editor = !!code && mode === 'editor'
  const pause = useCallback(() => player.pause(), [player])
  const resume = useCallback(() => session.play(), [session])

  useEffect(() => { session.setVoice(settings.boardVoice) }, [session, settings.boardVoice])
  useEffect(() => { props.scene(props.topicId, sceneTitle(snapshot.scene?.title)) }, [props.scene, props.topicId, snapshot.scene?.title])
  useEffect(() => () => { props.scene(props.topicId, undefined) }, [props.scene, props.topicId])
  useEffect(() => { player.setRate(settings.boardSpeed) }, [player, settings.boardSpeed])
  useEffect(() => { player.setMotion(settings.boardMotion) }, [player, settings.boardMotion])
  useEffect(() => { session.setVisible(props.visible && inView && pageVisible, editor) }, [session, props.visible, inView, pageVisible, editor])
  useEffect(() => {
    if (props.playRequest !== undefined) session.playCall(props.playRequest)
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
      if (props.viewer) board.current?.style.setProperty('--citer-canvas-width', `${entry.contentRect.width}px`)
      const ratio = Math.min(2, globalThis.devicePixelRatio || 1)
      session.resize(Math.max(1, Math.round(entry.contentRect.width * ratio)), Math.max(1, Math.round(entry.contentRect.height * ratio)))
    })
    resize.observe(box)
    const intersection = new IntersectionObserver((entries) => { setInView(entries.some(entry => entry.isIntersecting)) })
    intersection.observe(board.current ?? box)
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

  const playing = snapshot.state === 'playing' || snapshot.state === 'buffering' || snapshot.state === 'waiting-teacher'
  const waiting = snapshot.state === 'waiting-student'
  const timeout = snapshot.check === null && settings.boardCheckTimeout !== 0 ? 10 : settings.boardCheckTimeout
  const respond = (answer?: string, correct?: boolean): void => {
    const { scene, beat, check } = snapshot
    if (!waiting || player.getSnapshot().state !== 'waiting-student') return
    if (check !== null && scene !== null && beat !== null) {
      const expected = check.answer === undefined ? undefined : check.choices?.[check.answer]
      const text = [correct === undefined ? '' : correct ? t('correct') : t('wrong'),
        expected === undefined || correct ? '' : t('answer', { answer: expected }), check.explain].filter(Boolean).join(' ')
      setFeedback(text ? { text, start: snapshot.t, end: snapshot.t + readingTime(plain(text)) * snapshot.rate, beat: beat.index, correct } : null)
      if (answer !== undefined && props.client.answer) {
        void props.client.answer({ topicId: props.topicId, sceneId: scene.id, beatId: beat.id, question: check.ask, answer, correct })
          .catch((_lost: unknown) => false).then(saved => { if (!saved) setNotice(t('answerFailed')) })
      }
    }
    if (board.current?.contains(document.activeElement)) board.current.focus({ preventScroll: true })
    session.continue()
  }
  const showFeedback = feedback !== null && snapshot.t >= feedback.start && snapshot.t < feedback.end && !waiting
  useEffect(() => { if (feedback && !showFeedback && !waiting) setFeedback(null) }, [feedback, showFeedback, waiting])
  const remoteVoice = settings.boardVoice && view.speaker !== 'here'
  const voice = saving || snapshot.state === 'buffering' ? 'preparing' : remoteVoice ? 'elsewhere' : view.voice.state
  const voiceLabel = remoteVoice ? t(view.speaker === 'browser' ? 'inBrowser' : view.speaker === 'elsewhere' ? 'otherWindow' : 'takeVoice') : settings.boardVoice ? t('mute') : t('unmute')
  const changeVoice = async (on: boolean): Promise<void> => {
    if (saving) return
    if (!props.viewer && on && !settings.boardVoice && !acknowledged && !billing) { setBilling(true); return }
    setBilling(false)
    setSaving(true)
    setNotice(null)
    const granted = !on || await session.takeVoice()
    const accepted = granted && (on === settings.boardVoice || await props.client.voice(on).catch((_unavailable: unknown) => false))
    if (accepted) setAcknowledged(true)
    else setNotice(t(props.viewer ? 'voiceInDSH' : 'voiceSaveFailed'))
    setSaving(false)
  }

  const ask = async (): Promise<void> => {
    if (!props.ask) return
    const moment = player.moment()
    if (moment === null) return
    player.pause()
    const time = clock(moment.t)
    const beat = snapshot.beat === null ? moment.beat : String(snapshot.beat.index + 1)
    const name = sceneTitle(moment.sceneTitle)
    const title = name === undefined ? names[player.getSnapshot().scene?.index ?? 0] ?? fallback : t('quoteTitle', { scene: name })
    const detail = t('quoteDetail', { beat, time })
    // What was on the board then, as the render worker sees it: one bounded line with quoted text.
    const visible = await player.describe()
    const body = [moment.narration, visible].filter(part => part !== '').join('\n')
    const quote = `${title} · ${detail}\n${body}`.trim()
    const result = await props.ask(props.sourceId, props.topicId, quote, { label: t('quoteLabel', { time }), title, detail, body })
    setNotice(result.ok ? t('asked') : t('askFailed'))
  }

  const local = !props.viewer && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  const screen = async (open: boolean): Promise<void> => {
    if (!local || !props.client.screen || opening) return
    setOpening(true)
    try {
      const position = player.position(true)
      const url = await props.client.screen({ topicId: props.topicId, options: open ? {
        speed: snapshot.rate, captions: settings.boardCaptions, countdown: settings.boardCheckTimeout,
        language: t('language') === 'zh' ? 'zh' : 'en', motion: settings.boardMotion,
        ...(code ? { codeView: mode, title: lectureTitle?.slice(0, 200), dark: board.current?.ownerDocument.body.hasAttribute('data-ds-dark-theme') ?? false } : {}),
        ...(position ? { position } : {}),
      } : null })
      if (url && open) window.open(url, '_blank', 'noopener,noreferrer')
    } catch (_unavailable: unknown) { setNotice(t('launchFailed')) }
    finally { setOpening(false) }
  }

  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape' && props.classMode.entered && !event.defaultPrevented && !event.nativeEvent.isComposing) {
      event.preventDefault()
      props.classMode.toggle()
      return
    }
    if (event.target !== event.currentTarget) return
    if (event.key === ' ') { event.preventDefault(); if (waiting) session.continue(); else session.toggle() }
    else if (event.key === 'ArrowRight') { event.preventDefault(); player.next() }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); player.previous() }
  }

  // Nothing is drawn at the start of a scene, so a board waiting there would look broken. Code and old boards show content at once.
  const blank = snapshot.state === 'paused' && view.status === 'ready' && !view.empty && !code ? timeline.sceneStart.lastIndexOf(snapshot.t) : -1
  const atStart = blank >= 0 && !timeline.scenes[blank]?.legacy
  const startTitle = sceneTitle(timeline.scenes[blank]?.title) ?? props.topicTitle ?? names[Math.max(0, blank)]
  // A board that already shows the title, or what the scene kept, needs no second one on its cover.
  const showsTitle = timeline.scenes[blank]?.drawnAtStart !== true
  const status = statusLine(view, snapshot, t)
  // Beside the words, so the board keeps its size when the state comes and goes. The words of an answered question are over.
  const state = !code && status?.tone === 'info' ? status.text : null
  const caption = !editor && settings.boardCaptions && !(showFeedback && snapshot.beat?.index === feedback.beat)
  return (
    <div className={css.container}><div className={css.layout} data-split={code && !editor || undefined}>
    <div ref={board} className={css.root} tabIndex={0} onKeyDown={onKey} aria-label={names[snapshot.scene?.index ?? 0] ?? t('title')} data-citeciter-board={props.topicId} data-viewer={props.viewer ? '' : undefined}
      data-state={snapshot.state} data-beats={snapshot.ticks.length} data-live={snapshot.live ? 'true' : 'false'} data-connection={view.status} data-code-view={code ? mode : undefined}>
      {code && <div className={css.header}>
        <strong title={lectureTitle}>{lectureTitle}</strong>
        {status?.tone === 'info' && <span className={css.status} role="status">{status.text}</span>}
        <div role="group" aria-label={t('view')} className={css.switch}>
          {(['board', 'editor'] as const).map(value => <button key={value} type="button" aria-pressed={mode === value} disabled={switching} onClick={() => { void changeView(value) }}>{t(value)}</button>)}
        </div>
      </div>}
      <div className={css.stage} hidden={editor}>
        <div ref={frame} className={css.frame}>
          {view.status === 'ready' && view.empty && <div className={css.empty}>{view.preview?.title ?? (view.writing ? t('writing') : t('empty'))}</div>}
          {props.expand && <Tooltip label={t('expand')} portal={props.portal}><button type="button" aria-label={t('expand')} className={css.expand} onClick={props.expand} /></Tooltip>}
          {atStart && <button type="button" className={css.start} aria-label={`${t('play')} · ${startTitle}`}
            onClick={() => { board.current?.focus({ preventScroll: true }); session.play() }}>
            <span className={css.startIcon}><Glyph d={PLAY} /></span>
            {showsTitle && <span className={css.startTitle}>{startTitle}</span>}
            <span className={css.startTime}>{clock(snapshot.duration - snapshot.t)}</span>
          </button>}
        </div>
      </div>
      {code && editor && <div className={css.editor}><Suspense fallback={<p className={css.status}>{t('loading')}</p>}>
        <Editor {...code} file={session.file} playing={playing} motion={settings.boardMotion} spoken={session.spoken}
          pause={pause} resume={resume} attachSketch={session.attachSketch} />
      </Suspense></div>}
      <Seat kind={waiting ? 'question' : showFeedback ? 'feedback' : 'caption'} motion={settings.boardMotion === 'full'}>
        {waiting ? <QuestionSeat key={`${snapshot.scene?.id}:${snapshot.beat?.id}`} check={snapshot.check} seconds={timeout} viewer={!!props.viewer}
          hidden={!(props.visible && inView && pageVisible) && view.voice.state !== 'on'} done={respond} t={t} /> : <>
          {(showFeedback || caption || state !== null) && <div className={css.line}>
            <div className={css.words}>
              {showFeedback && <div className={css.result} role="status">
                {feedback.correct !== undefined && <span aria-hidden="true"><Glyph d={feedback.correct ? 'M3 8l3.2 3.5L13 4' : 'M4 4l8 8M12 4l-8 8'} /></span>}
                <p className={css.explain}><Rich text={feedback.text} /></p>
              </div>}
              {caption && <Caption snapshot={snapshot} />}
            </div>
            {state !== null && <span className={css.status} role="status">{state}</span>}
          </div>}
          {code && !editor && active && <div className={css.place}>
            {active.reason?.quoted && active.reason.seq !== undefined && actions.openReason && <button type="button" title={active.reason.text} onClick={() => actions.openReason?.(active.reason!.seq!)}>{t('reason')} ↗</button>}
            {path && line && (!old && actions.openFile ? <button type="button" title={path} onClick={() => actions.openFile?.(path, line)}>{locationLabel} ↗</button> : <span title={path}>{locationLabel}</span>)}
          </div>}
        </>}
      </Seat>
      {local && view.screen !== 'closed' && <div className={css.voiceNote} role="status" data-screen={view.screen}>
        <span>{t(view.screen === 'expired' ? 'launchFailed' : view.screen === 'opening' ? 'launching' : view.screen === 'disconnected' ? 'reloading' : view.speaker === 'browser' ? 'listening' : 'watching')}</span>
        {view.screen !== 'expired' && <Button size="sm" disabled={opening} onClick={() => { void screen(false) }}>{t('closeScreen')}</Button>}
      </div>}
      {billing && !settings.boardVoice && <div className={css.voiceNote} role="status">
        <span>{t('billing')}</span>
        <Button size="sm" onClick={() => { setBilling(false) }}>{t('cancel')}</Button>
        <Button variant="primary" size="sm" onClick={() => { void changeVoice(true) }}>{t('enable')}</Button>
      </div>}
      {(view.voice.state === 'blocked' || view.voice.state === 'failed') && <div className={css.voiceNote} role="status" data-tone="warn">
        <span>{view.voice.state === 'failed' ? t('voiceFailed', { message: voiceReason(view.voice, t) }) : t('voiceBlocked')}</span>
        <Button size="sm" variant="outline" onClick={() => { session.unlockVoice() }}>{view.voice.state === 'blocked' ? t('unlock') : t('retry')}</Button>
      </div>}
      {snapshot.renderFailure !== null && <div className={css.voiceNote} role="alert"><span>{t('renderFailed', { message: snapshot.renderFailure })}</span>
        <IconButton label={t('dismiss')} icon={<Glyph d="M4 4l8 8M12 4l-8 8" />} onClick={() => { player.dismissRenderFailure() }} />
      </div>}
      {notice && <div className={css.voiceNote} role="status"><span>{notice}</span>
        <IconButton label={t('dismiss')} icon={<Glyph d="M4 4l8 8M12 4l-8 8" />} onClick={() => { setNotice(null) }} />
      </div>}
      {status !== null && status.tone !== 'info' && <p className={css.status} data-tone={status.tone} role={status.tone === 'error' ? 'alert' : undefined}>{status.text}</p>}
      {snapshot.state === 'ended' && !view.empty && !view.writing && props.SaveNote && <props.SaveNote topicId={props.topicId} />}
      <div className={css.transport} data-board-transport="">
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
        <div className={css.scrub} data-segments={code ? '' : undefined}>
        {code && <div className={css.segments} aria-hidden="true">{timeline.sceneStart.map((start, i) => {
          const length = Math.max(1, (timeline.sceneStart[i + 1] ?? snapshot.duration) - start)
          return <span key={i} style={{ flexGrow: length }}><span style={{ width: `${Math.max(0, Math.min(100, (snapshot.t - start) / length * 100))}%` }} /></span>
        })}</div>}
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
        </div>
        <span className={css.time}>{clock(snapshot.t)} / {clock(snapshot.duration)}</span>
        <select className={css.speed} aria-label={t('speed')} disabled={savingSpeed} value={String(snapshot.rate)} onChange={event => { void changeSpeed(Number(event.currentTarget.value)) }}>
          {BOARD_SPEEDS.map(rate => <option key={rate} value={String(rate)}>{rate}×</option>)}
        </select>
        <IconButton label={voiceLabel} tooltipSide="top" portal={props.portal}
          data-voice={voice} className={css.voice} disabled={saving || view.status !== 'ready'} aria-pressed={settings.boardVoice && !remoteVoice}
          icon={<Glyph d={VOICE_ICONS[voice]} />} onClick={() => { void changeVoice(remoteVoice || !settings.boardVoice) }} />
        {props.ask && <Button size="sm" className={css.ask} disabled={snapshot.beat === null} onClick={() => { void ask() }}>{t('ask')}</Button>}
        {local && <IconButton label={t('openScreen')} tooltipSide="top" portal={props.portal} icon={<Glyph d={OPEN_BROWSER} />}
          disabled={opening || view.status !== 'ready'} onClick={() => { void screen(true) }} />}
        {props.viewer && !editor && <Button size="sm" aria-pressed={settings.boardCaptions} onClick={props.viewer.toggleCaptions}>{t('captions')}</Button>}
        <IconButton
          label={props.viewer ? t(props.classMode.active ? 'exitFull' : 'full') : t(props.classMode.active ? 'classModeExit' : 'classMode')}
          portal={props.portal}
          tooltipSide="top"
          aria-pressed={props.classMode.active}
          icon={<Glyph d={props.classMode.active ? LEAVE_CLASS : ENTER_CLASS} />}
          onClick={() => { props.classMode.toggle() }}
        />
      </div>
      {!view.empty && !code && <Outline player={player} timeline={timeline} names={names} current={snapshot.beat?.index} t={t} />}
    </div>
    {code && !editor && <div className={css.parts}><Suspense fallback={null}><Parts {...code} /></Suspense></div>}
    </div></div>
  )
}

/** The timeline reference is stable between feed or timing changes; don't rebuild the outline at 10 Hz. */
const Outline = memo(function Outline({ player, timeline, names, current, t }: {
  readonly player: LecturePlayer
  readonly names: readonly string[]
  readonly timeline: ReturnType<LecturePlayer['timeline']>
  readonly current: number | undefined
  readonly t: BoardPageProps['t']
}) {
  return (
    <div className={css.remainder}>
      <nav className={css.outline} data-board-outline="" aria-label={t('outline')}>
        {timeline.beats.map((beat, index) => (
          <div key={`${beat.scene}:${beat.info.beat}`}>
            {beat.local === 0 && <h3 className={css.scene}>{names[beat.scene]}</h3>}
            <button type="button" aria-current={current === index ? 'step' : undefined} className={css.step} onClick={() => { player.seekBeat(index) }}>
              <span>{clock(beat.start)}</span>
              <span>{plain(beat.info.text) || beat.chapter || t('step', { number: index + 1 })}</span>
            </button>
          </div>
        ))}
      </nav>
    </div>
  )
})

/**
 * The line under the board: connection failures, a rejected step, writing, voice problems and notices.
 * @returns the text and its tone, or `null` when there is nothing to say.
 */
function statusLine(view: BoardView, snapshot: PlayerSnapshot, t: BoardPageProps['t']): { text: string; tone: 'info' | 'warn' | 'error' } | null {
  if (view.status === 'failed') return { text: t('failed', { message: view.failure }), tone: 'error' }
  if (view.held !== null) return { text: t('held'), tone: 'warn' }
  if (snapshot.state === 'buffering') return { text: t('preparing'), tone: 'info' }
  if (snapshot.state === 'waiting-teacher') return { text: t('teacher'), tone: 'info' }
  if (view.writing || (snapshot.live && snapshot.state !== 'ended')) return { text: t('writing'), tone: 'info' }
  if (snapshot.state === 'ended' && snapshot.duration > 0) return { text: t('ended'), tone: 'info' }
  return null
}

/**
 * Why narration is silent, in the student's language when the Host gave a known code.
 * @returns the reason text.
 */
function voiceReason(failure: { readonly code: string; readonly message: string }, t: BoardPageProps['t']): string {
  if (failure.code === 'service-unavailable' || failure.code === 'no-service' || failure.code === 'no-provider') return t('voiceNoService')
  if (failure.code === 'sign-in-required' || failure.code === 'api-key-invalid') return t('voiceSignIn')
  if (failure.code === 'rate-limited' || failure.code === 'quota-exceeded') return t('voiceQuota')
  if (failure.code === 'disabled') return t('voiceOff')
  if (failure.code === 'timeout') return t('voiceTimeout')
  if (failure.code === 'invalid-audio') return t('voiceInvalid')
  return failure.message
}

function Caption({ snapshot }: { readonly snapshot: PlayerSnapshot }) {
  const caption = snapshot.caption
  if (caption === null) return <p className={css.caption} aria-live="off" />
  if (caption.text.includes('$')) return <p className={css.caption} aria-live="off"><Rich text={caption.text} /></p>
  const cut = Math.round(caption.text.length * caption.spoken)
  return (
    <p className={css.caption} aria-live="off">
      <span>{caption.text.slice(0, cut)}</span>
      <span className={css.upcoming}>{caption.text.slice(cut)}</span>
    </p>
  )
}

/** The row of choices, fitted to the card before it shows, when the card gets another width and when a formula in a choice is set. */
function Choices({ children }: { readonly children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = row.current!
    fitChoices(el)
    const observer = new ResizeObserver(() => { fitChoices(el) })
    for (const part of [el, ...el.children]) observer.observe(part)
    return () => { observer.disconnect() }
  }, [])
  return <div className={css.choices} ref={row}>{children}</div>
}

/**
 * One countdown per hold. Preserve the remaining fraction of a second while the student reads or types. The hint often
 * gives the answer away, so it shows only when asked for; reading it holds the countdown like any other focus in the card.
 */
function QuestionSeat({ check, done, t, seconds, hidden, viewer }: {
  readonly check: PlayerSnapshot['check']
  readonly done: (answer?: string, correct?: boolean) => void
  readonly t: BoardPageProps['t']
  readonly seconds: number
  readonly hidden: boolean
  readonly viewer: boolean
}) {
  const [answer, setAnswer] = useState('')
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [left, setLeft] = useState(seconds)
  const [hinted, setHinted] = useState(false)
  const hint = useRef<HTMLParagraphElement>(null)
  // The button goes when the hint shows; the focus it had moves to the hint instead of leaving the card.
  useLayoutEffect(() => { if (hinted) hint.current?.focus({ preventScroll: true }) }, [hinted])
  const remaining = useRef(seconds * 1000)
  const frozen = hover || focus || hidden
  const finish = useRef(done)
  useEffect(() => { finish.current = done }, [done])
  useEffect(() => { remaining.current = seconds * 1000; setLeft(seconds) }, [seconds])
  useEffect(() => {
    if (frozen || seconds === 0) return
    const deadline = performance.now() + remaining.current
    let timer: ReturnType<typeof setTimeout>
    const tick = (): void => {
      const ms = deadline - performance.now()
      if (ms <= 0) { finish.current(); return }
      const next = Math.ceil(ms / 1000)
      setLeft(next)
      timer = setTimeout(tick, Math.ceil(ms - (next - 1) * 1000))
    }
    tick()
    return () => { clearTimeout(timer); remaining.current = Math.max(0, deadline - performance.now()) }
  }, [frozen, seconds])
  const submit = (): void => { done(answer.trim() || undefined) }
  return (
    <section className={css.seat} aria-label={check ? t('check') : t('think')} data-board-question={check ? 'check' : 'wait'}
      onPointerEnter={event => { if (event.pointerType !== 'touch') setHover(true) }} onPointerLeave={() => { setHover(false) }}
      onFocus={() => { setFocus(true) }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false) }}>
      <div className={css.seatHead}>
        {check ? <p className={css.question}><Rich text={check.ask} /></p> : <p className={css.seatLabel}>{t('think')}</p>}
        <div className={css.seatActions}>
          {seconds !== 0 && <span className={css.timer} role="timer">{t(frozen ? 'frozen' : 'countdown', { seconds: left })}</span>}
          {check?.hint !== undefined && !hinted && <Button size="sm" variant="outline" onClick={() => { setHinted(true) }}>{t('showHint')}</Button>}
          <Button size="sm" variant="outline" onClick={submit}>{answer.trim() ? t('reply') : t('continue')}</Button>
        </div>
      </div>
      {check !== null && <>
        {hinted && check.hint !== undefined && <p ref={hint} tabIndex={-1} className={css.hint}><Rich text={t('hint', { hint: check.hint })} /></p>}
        {check.choices !== undefined ? (
          <Choices>
            {check.choices.map((choice, i) => (
              viewer ? <span key={i} className={css.readChoice}><Rich text={choice} /></span> :
                <Button key={i} variant="outline" size="sm" className={css.choice}
                  onClick={() => { done(choice, check.answer === undefined ? undefined : check.answer === i) }}><Rich text={choice} /></Button>
            ))}
            {viewer && <span className={css.hint}>{t('answerInDSH')}</span>}
          </Choices>
        ) : viewer ? <p className={css.hint}>{t('answerInDSH')}</p> : <TextInput aria-label={t('answerLabel')} placeholder={t('answerPlaceholder')} value={answer} maxLength={500}
          onChange={event => { setAnswer(event.currentTarget.value) }} onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) submit() }} />}
      </>}
    </section>
  )
}
