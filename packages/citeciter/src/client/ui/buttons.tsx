/**
 * Citer's own copies of the few host controls it needs (dsh-client-ui-primitives 0.3.0-rc.4), because plugins must not
 * load host UI packages at runtime. Markup, sizes and accessibility follow the originals; classes are renamed and only
 * host tokens are used. Overlays (tooltips, dialogs) render through the host's document portal.
 */
import {
  cloneElement, forwardRef, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type FocusEvent,
  type PointerEvent, type ReactElement, type ReactNode, type Ref,
} from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { GlobalStandardProps } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './buttons.module.css'

/** The host's body portal, from the `useDocumentPortal` standard prop. */
export type Portal = ReturnType<GlobalStandardProps['useDocumentPortal']>

export function classes(...names: readonly (string | false | undefined)[]): string {
  return names.filter(name => typeof name === 'string' && name !== '').join(' ')
}

/** Props of {@link Button}. */
export type ButtonProps = {
  readonly variant?: 'ghost' | 'outline' | 'primary' | 'danger'
  readonly size?: 'md' | 'sm'
  readonly icon?: ReactNode
} & ButtonHTMLAttributes<HTMLButtonElement>

/** Text button: ghost by default; `sm` is the 28px compact control. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'ghost', size = 'md', icon, className, children, ...rest }, ref,
) {
  return (
    <button ref={ref} type="button" className={classes(css.button, css[variant], size === 'sm' && css.small, className)} {...rest}>
      {icon !== undefined && <span className={css.glyph} aria-hidden="true">{icon}</span>}
      {children}
    </button>
  )
})

type AnchorProps = {
  readonly ref?: Ref<HTMLElement> | undefined
  readonly onPointerEnter?: ((event: PointerEvent<HTMLElement>) => void) | undefined
  readonly onPointerLeave?: ((event: PointerEvent<HTMLElement>) => void) | undefined
  readonly onPointerDown?: ((event: PointerEvent<HTMLElement>) => void) | undefined
  readonly onFocus?: ((event: FocusEvent<HTMLElement>) => void) | undefined
  readonly onBlur?: ((event: FocusEvent<HTMLElement>) => void) | undefined
  readonly 'aria-describedby'?: string | undefined
}

/** Hover delay of host action tooltips. */
const HOVER_DELAY_MS = 500

/**
 * Hover and keyboard-focus tooltip in the host's style: after 500 ms of hover, at once on keyboard focus, hidden on
 * leave, blur or press. The timer exists only while the pointer rests on the anchor.
 * @param props - label, portal, preferred side, and one anchor element.
 * @returns the anchor with the bubble portaled to the document body while shown.
 */
export function Tooltip({ label, portal: Portal, side = 'bottom', children }: {
  readonly label: string
  readonly portal: Portal
  readonly side?: 'bottom' | 'top'
  readonly children: ReactElement<AnchorProps>
}) {
  const id = useId()
  const anchor = useRef<HTMLElement | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [place, setPlace] = useState<{ x: number; y: number } | undefined>(undefined)
  const cancel = (): void => {
    if (timer.current !== undefined) clearTimeout(timer.current)
    timer.current = undefined
  }
  const show = (): void => {
    cancel()
    const rect = anchor.current?.getBoundingClientRect()
    if (rect === undefined) return
    setPlace({ x: rect.left + rect.width / 2, y: side === 'top' ? rect.top - 6 : rect.bottom + 6 })
  }
  const hide = (): void => {
    cancel()
    setPlace(undefined)
  }
  useEffect(() => cancel, [])
  // Centred on its anchor, a bubble next to the window edge would be cut off; it moves inward just enough.
  const keepInside = (bubble: HTMLSpanElement | null): void => {
    if (bubble === null) return
    bubble.style.marginLeft = ''
    const rect = bubble.getBoundingClientRect()
    const shift = Math.min(0, window.innerWidth - 8 - rect.right) || Math.max(0, 8 - rect.left)
    if (shift !== 0) bubble.style.marginLeft = `${shift}px`
  }
  const own = children.props
  const anchorRef = (element: HTMLElement | null): void => {
    anchor.current = element
    const forwarded = own.ref
    if (typeof forwarded === 'function') forwarded(element)
    else if (forwarded !== undefined && forwarded !== null) (forwarded as { current: HTMLElement | null }).current = element
  }
  const anchorElement = cloneElement(children, {
    ref: anchorRef,
    'aria-describedby': place === undefined ? own['aria-describedby'] : id,
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      own.onPointerEnter?.(event)
      if (event.pointerType !== 'touch') {
        cancel()
        timer.current = setTimeout(show, HOVER_DELAY_MS)
      }
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) => { own.onPointerLeave?.(event); hide() },
    onPointerDown: (event: PointerEvent<HTMLElement>) => { own.onPointerDown?.(event); hide() },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      own.onFocus?.(event)
      if (event.currentTarget.matches(':focus-visible')) show()
    },
    onBlur: (event: FocusEvent<HTMLElement>) => { own.onBlur?.(event); hide() },
  })
  return (
    <>
      {anchorElement}
      {place !== undefined && label !== '' && (
        <Portal>
          <span ref={keepInside} id={id} role="tooltip" className={css.tooltip} data-side={side} style={{ left: place.x, top: place.y }}>{label}</span>
        </Portal>
      )}
    </>
  )
}

/** Props of {@link IconButton}. */
export type IconButtonProps = {
  /** Accessible name, also the tooltip text. */
  readonly label: string
  readonly icon: ReactNode
  /** Host portal for the tooltip; without it the button shows no tooltip. */
  readonly portal?: Portal | undefined
  /** `toolbar` 28px square, `message` the reply action row, `row` a list-row action. */
  readonly look?: 'toolbar' | 'message' | 'row'
  readonly tooltipSide?: 'bottom' | 'top'
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>

/** Icon-only button with an accessible name and a tooltip on hover and keyboard focus. */
export function IconButton({ label, icon, portal, look = 'toolbar', tooltipSide = 'bottom', className, ...rest }: IconButtonProps) {
  const button = (
    <button
      type="button"
      aria-label={label}
      className={classes(css.iconButton, look === 'message' && css.messageAction, look === 'row' && css.rowAction, className)}
      {...rest}
    >
      {icon}
    </button>
  )
  return portal === undefined ? button : <Tooltip label={label} portal={portal} side={tooltipSide}>{button}</Tooltip>
}
