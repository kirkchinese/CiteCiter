import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-store'
import { actionDelivery, draftAction, localizedWheelSlots, type CiteAction } from '../../actions.ts'
import type { ActionSource } from '../action-controller.ts'
import type { CompanionSnapshot } from '../companion-controller.ts'
import type { SelectionAnchor, SelectionToolbarSnapshot } from '../selection-toolbar.ts'
import { OverlayPortal } from './OverlayPortal.tsx'
import mascotUrl from '../assets/citeciter-mascot.png'
import { isChinese, t, useLocale } from '../i18n.ts'
import css from './SelectionToolbar.module.css'

const INLINE_ACTIONS = 4
const GAP = 8

/** Toolbar callbacks; the controllers stay with the Client plugin. */
export interface SelectionToolbarActions {
  readonly dismiss: () => void
  readonly run: (source: ActionSource, action: CiteAction, x: number, y: number, newTopic?: boolean) => void
  readonly quote: (source: Extract<ActionSource, { kind: 'conversation' | 'quote' }>) => void
}

/**
 * Place the toolbar below the selection, or above it near the bottom edge. The anchor comes from
 * getBoundingClientRect, in viewport pixels; a fixed element inside a CSS-zoomed container has its
 * offsets scaled by that zoom, so they are converted into the container's own units first.
 */
function place(anchor: SelectionAnchor, width: number, height: number, container: Element | null): { left: number, top: number } {
  const zoom = (container as { currentCSSZoom?: number } | null)?.currentCSSZoom ?? 1
  const viewportWidth = window.innerWidth / zoom
  const viewportHeight = window.innerHeight / zoom
  const x = anchor.x / zoom
  const left = Math.max(GAP, Math.min(x - width / 2, viewportWidth - width - GAP))
  const below = anchor.bottom / zoom + GAP
  const top = below + height <= viewportHeight - GAP ? below : Math.max(GAP, anchor.top / zoom - height - GAP)
  return { left, top }
}

/**
 * Actions for the current selection: the first configured actions inline with Quote second, the
 * rest and "Ask in a new Topic" under a menu. Pressing a button never moves focus or clears the selection first.
 */
export function SelectionToolbar({ useToolbar, useCompanion, toolbar }: {
  readonly useToolbar: SnapshotSelectorHook<SelectionToolbarSnapshot>
  readonly useCompanion: SnapshotSelectorHook<CompanionSnapshot>
  readonly toolbar: SelectionToolbarActions
}) {
  useLocale()
  const current = useToolbar(value => value.current)
  const savedSlots = useCompanion(value => value.settings.wheelSlots)
  const preference = useCompanion(value => value.settings.actionDelivery)
  const slots = localizedWheelSlots(savedSlots, isChinese())
  const ref = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ left: number, top: number } | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  useEffect(() => { setMenuOpen(false); setQuoteError(null) }, [current])
  useLayoutEffect(() => {
    const element = ref.current
    if (current === null || element === null) { setPosition(null); return }
    setPosition(place(current.anchor, element.offsetWidth, element.offsetHeight, element.parentElement))
  }, [current, preference, savedSlots, quoteError])
  if (current === null) return null
  const actions = slots.filter((slot): slot is CiteAction => slot !== null)
  const inline = actions.slice(0, INLINE_ACTIONS)
  const more = actions.slice(INLINE_ACTIONS)
  const choose = (action: CiteAction, newTopic = false) => {
    toolbar.run(current.source, action, current.anchor.x, current.anchor.bottom, newTopic)
    toolbar.dismiss()
    if (current.source.kind !== 'document') window.getSelection()?.removeAllRanges()
  }
  const actionButton = (action: CiteAction, index: number, menu = false) => {
    const send = actionDelivery(action, preference) === 'send'
    const outcome = action.ask ? t('settings.toolbar.ask') : send ? t('settings.actions.send') : t('settings.actions.draft')
    return <button key={index} type="button" role={menu ? 'menuitem' : undefined} aria-description={outcome}
      title={action.ask ? outcome : `${outcome} · ${action.prompt}`} onClick={() => choose(action)}>
      {action.label}{send && <span className={css.send} aria-hidden="true">↗</span>}
    </button>
  }
  const quote = () => {
    // Citer references use the same model, retry and selection retention as Ask. Main-chat chips stay native.
    if (current.source.kind === 'document' || current.source.kind === 'topic') {
      choose(draftAction(t('settings.toolbar.quote')))
      return
    }
    setQuoteError(null)
    try {
      toolbar.quote(current.source)
      toolbar.dismiss()
      window.getSelection()?.removeAllRanges()
    } catch (error) {
      setQuoteError(error instanceof Error ? error.message : String(error))
    }
  }
  // A passage of a Topic's own transcript continues that Topic.
  const inTopic = current.source.kind === 'topic'
  const style = (position === null ? { visibility: 'hidden', left: 0, top: 0 } : position) as CSSProperties
  return <OverlayPortal>
    <div ref={ref} className={css.toolbar} style={style} role="toolbar" aria-label={t('settings.toolbar.title')} data-citeciter-toolbar
      onMouseDown={event => event.preventDefault()} onPointerDown={event => event.preventDefault()}>
      <img className={css.mark} src={mascotUrl} alt="" aria-hidden="true" />
      {/* The first action keeps its place; Quote follows it, then the other actions. */}
      {inline[0] && actionButton(inline[0], 0)}
      <button type="button" title={inTopic ? t('settings.toolbar.quoteTopic') : current.source.kind === 'document' ? t('settings.toolbar.quoteCiter') : t('settings.toolbar.quoteMain')} onClick={quote}>{t('settings.toolbar.quote')}</button>
      {quoteError !== null && <span className={css.error} role="alert" title={quoteError}>{quoteError}</span>}
      {inline.slice(1).map((action, index) => actionButton(action, index + 1))}
      {(more.length > 0 || !inTopic) && <button type="button" className={css.more} aria-label={t('settings.toolbar.more')} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10h.01M10 10h.01M15 10h.01" /></svg>
      </button>}
      {menuOpen && <div className={css.menu} role="menu" aria-label={t('settings.toolbar.more')}>
        {more.map((action, index) => actionButton(action, index, true))}
        {more.length > 0 && !inTopic && <hr />}
        {!inTopic && <button type="button" role="menuitem" onClick={() => choose(actions.find(action => action.ask) ?? draftAction(t('settings.toolbar.newTopic')), true)}>{t('settings.toolbar.askNewTopic')}</button>}
      </div>}
    </div>
  </OverlayPortal>
}
