/** Standalone browser entry. This page has no DSH module loader, services, session token or composer.
 * The page bundles its own copy of the render worker because the DSH asset route serves images and fonts only.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { z } from 'zod'
import { BOARD_SCHEMAS, type ScreenOptions, type SpeakFrame } from '../../shared/board.ts'
import { CODE_SCHEMAS } from '../../shared/code.ts'
import { dictionaries as codeStrings } from '../code/locale.ts'
import type { BoardClient, LectureStream } from './board-client.ts'
import BoardPage, { type BoardPageProps } from './board-page.tsx'
import { dictionaries as common } from './locale.ts'
import { dictionaries as local } from './page-locale.ts'
import './screen.module.css'

const launch = location.hash.slice(1)
const dictionaries = { zh: { ...common.zh, ...local.zh }, en: { ...common.en, ...local.en } }
history.replaceState(null, '', '/')
const key = 'citer-screen'
const controller = new AbortController()

/** A private browser may refuse storage. The original launch remains usable, only reload is unavailable. */
function savedSession(value?: string | null): string | null {
  try {
    if (value === undefined) return sessionStorage.getItem(key)
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch (_storageBlocked: unknown) { return null }
  return value
}
const localId = 'screen'
const root = createRoot(document.getElementById('board')!)
const end = z.strictObject({ type: z.literal('end'), reason: z.enum(['replaced', 'closed', 'released']) })
const screenOptions = BOARD_SCHEMAS.BoardScreenInput.shape.options.unwrap()
let strings: typeof dictionaries.zh = navigator.language.startsWith('zh') ? dictionaries.zh : dictionaries.en
const t: BoardPageProps['t'] = (name, parameters) => (strings[name as keyof typeof strings] ?? name)
  .replace(/\{(\w+)\}/gu, (_, field: string) => String(parameters?.[field] ?? ''))

function stop(reason: 'replaced' | 'closed' | 'disconnected'): void {
  controller.abort()
  if (reason !== 'disconnected') savedSession(null)
  root.render(<p role="status">{t(reason)}</p>)
}

function request(route: string, secret: string, signal: AbortSignal, body = ''): Promise<Response> {
  return fetch(route, { method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store', signal, body,
    headers: { Authorization: `Bearer ${secret}` } })
}

async function* lines(response: Response): AsyncGenerator<unknown> {
  if (!response.ok || !response.body) throw new Error('Disconnected')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  try {
    let pending = ''
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      pending += part.value
      if (pending.length > 64 * 1024 * 1024) throw new Error('Lecture too large')
      let next: number
      while ((next = pending.indexOf('\n')) >= 0) {
        yield JSON.parse(pending.slice(0, next))
        pending = pending.slice(next + 1)
      }
    }
  } finally { reader.releaseLock() }
}

/** A frozen file key and this screen's lecture are the only readable resources. */
function viewingClient(response: Response, token: string, source: ScreenOptions, stopStream: AbortController, setVoice: (on: boolean) => void): BoardClient {
  const stream: LectureStream = {
    async *[Symbol.asyncIterator]() {
      try {
        for await (const raw of lines(response)) {
          const closed = end.safeParse(raw)
          if (closed.success) { stop(closed.data.reason === 'replaced' ? 'replaced' : 'closed'); return }
          const value = BOARD_SCHEMAS.BoardLectureFrame.parse(raw)
          if (value.type === 'capture' || value.type === 'screen') continue
          yield { value, accept() {} }
        }
      } catch (_disconnected: unknown) { /* The viewer is revoked below; never leave a stale, playable lecture. */ }
      if (!stopStream.signal.aborted) stop('disconnected')
    },
    async dispose() { stopStream.abort() },
  }
  const positions: BoardClient['positions'] = new Map()
  if (source.position) {
    const { resume, round, ...position } = source.position
    positions.set(localId, { ...position, ...(round === undefined ? {} : { round }), ...(resume ? { resume } : {}) })
  }
  return {
    positions,
    played: new Map(), boards: new Set(), lecture: () => stream,
    async file(_topic, key, signal) {
      const result = await request('/file', token, AbortSignal.any([signal, stopStream.signal]), key)
      if (!result.ok) throw new Error('File unavailable')
      return CODE_SCHEMAS.CodeFileBody.parse(await result.json())
    },
    async claimVoice() { return (await request('/claim', token, stopStream.signal)).ok },
    async voice(on) {
      if (!on && !(await request('/mute', token, stopStream.signal)).ok) return false
      setVoice(on)
      return true
    },
    async *speak({ text }, signal): AsyncGenerator<SpeakFrame> {
      const result = await request('/speak', token, signal, text)
      if (result.status === 409) { yield { type: 'failed', code: 'disabled', message: '' }; return }
      for await (const frame of lines(result)) yield BOARD_SCHEMAS.BoardSpeakFrame.parse(frame)
    },
  }
}

function Portal({ children }: { children?: ReactNode }) { return <>{children}</> }
function title(_id: string, name?: string): void { document.title = name ? t('titleOf', { title: name }) : t('title') }

function Screen({ options, token, response, controller }: {
  options: ScreenOptions; token: string; response: Response; controller: AbortController
}) {
  const [voice, setVoice] = useState(false)
  const [captions, setCaptions] = useState(options.captions)
  const [full, setFull] = useState(false)
  const tCode = useMemo<NonNullable<BoardPageProps['tCode']>>(() => (name, parameters) => (codeStrings[options.language][name as keyof typeof codeStrings.zh] ?? name)
    .replace(/\{(\w+)\}/gu, (_, field: string) => String(parameters?.[field] ?? '')), [options.language])
  const client = useMemo(() => viewingClient(response, token, options, controller, setVoice), [response, token, options, controller])
  useEffect(() => {
    const changed = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', changed)
    return () => document.removeEventListener('fullscreenchange', changed)
  }, [])
  return <BoardPage topicId={localId} topicTitle={options.title} sourceId={localId} visible client={client} playRequest={undefined} expand={undefined} scene={title}
    settings={{ codeView: options.codeView ?? 'board', boardAutoOpen: false, boardVoice: voice, boardCaptions: captions, boardSpeed: options.speed,
      boardCheckTimeout: options.countdown, boardMotion: options.motion }}
    viewer={{ toggleCaptions: () => setCaptions(on => !on) }}
    classMode={{ active: full, toggle: () => { void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()) } }}
    portal={Portal} t={t} tCode={tCode} />
}

async function start(): Promise<void> {
  window.addEventListener('pagehide', () => { controller.abort(); root.unmount() }, { once: true })
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
  const secret = launch || savedSession()
  if (!secret || !/^[-\w]{43}$/u.test(secret)) { stop('closed'); return }
  root.render(<p role="status">{t('loading')}</p>)
  const response = await request('/watch', secret, controller.signal)
  const token = response.headers.get('X-Citer-Session')
  if (!response.ok || !token) { stop('closed'); return }
  savedSession(token)
  const bytes = Uint8Array.from(atob(response.headers.get('X-Citer-Options') ?? ''), c => c.charCodeAt(0))
  const options = screenOptions.parse(JSON.parse(new TextDecoder().decode(bytes)))
  strings = dictionaries[options.language]
  document.documentElement.lang = options.language
  const dark = options.dark ?? matchMedia('(prefers-color-scheme: dark)').matches
  document.body.toggleAttribute('data-ds-dark-theme', dark)
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  root.render(<Screen options={options} token={token} response={response} controller={controller} />)
}

void start().catch((_unavailable: unknown) => { stop('disconnected') })
