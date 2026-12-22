/**
 * Citer's own copies of the few host controls it needs (dsh-client-ui-primitives 0.3.0-rc.4), because plugins must not
 * load host UI packages at runtime. Markup, sizes and accessibility follow the originals; classes are renamed and only
 * host tokens are used. Overlays (tooltips, dialogs) render through the host's document portal.
 */
import {
  cloneElement, forwardRef, useEffect, useId, useLayoutEffect, useRef, useState,
  type ButtonHTMLAttributes, type CSSProperties, type FocusEvent, type InputHTMLAttributes,
  type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode, type Ref,
} from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { GlobalStandardProps } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './controls.module.css'

/** The host's body portal, from the `useDocumentPortal` standard prop. */
export type Portal = ReturnType<GlobalStandardProps['useDocumentPortal']>

function classes(...names: readonly (string | false | undefined)[]): string {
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
          <span id={id} role="tooltip" className={css.tooltip} data-side={side} style={{ left: place.x, top: place.y }}>{label}</span>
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

/**
 * Two-state switch; the state lives in `aria-checked` so the look cannot disagree with assistive technology.
 * @param props - controlled state, change handler, required accessible name.
 * @returns the switch.
 */
export function Switch({ checked, onChange, label, disabled = false, describedBy }: {
  readonly checked: boolean
  readonly onChange: (next: boolean) => void
  readonly label: string
  readonly disabled?: boolean
  readonly describedBy?: string | undefined
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      className={css.switch}
      onClick={() => { onChange(!checked) }}
    >
      <span className={css.thumb} />
    </button>
  )
}

/** Props of {@link TextInput}. */
export type TextInputProps = {
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'style'>

/** Single-line text field in the host's 32px frame. */
export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput({ className, style, ...rest }, ref) {
  return (
    <span className={classes(css.input, className)} style={style}>
      <input ref={ref} {...rest} />
    </span>
  )
})

/**
 * Multi-line text field in the same frame.
 * @param props - textarea attributes; `rows` sets the visible height.
 * @returns the field.
 */
export function TextArea({ className, ...rest }: { readonly className?: string | undefined } & Omit<
  InputHTMLAttributes<HTMLTextAreaElement>, 'className'> & { readonly rows?: number }) {
  return (
    <span className={classes(css.input, css.multiline, className)}>
      <textarea {...rest} />
    </span>
  )
}

/**
 * Segmented single choice as a radio group: arrow keys move the choice, the selected segment rides a raised indicator.
 * @param props - options, current value, change handler and accessible group name.
 * @returns the control.
 */
export function Segmented<T extends string>({ value, options, onChange, label, disabled = false, className }: {
  readonly value: T
  readonly options: readonly { readonly value: T; readonly label: string }[]
  readonly onChange: (next: T) => void
  readonly label: string
  readonly disabled?: boolean
  readonly className?: string | undefined
}) {
  const index = Math.max(0, options.findIndex(option => option.value === value))
  const move = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (step === 0 || options.length === 0) return
    event.preventDefault()
    const next = options[(index + step + options.length) % options.length]
    if (next !== undefined) onChange(next.value)
  }
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={classes(css.segments, className)}
      style={{ '--citer-segment-count': options.length, '--citer-segment-index': index } as CSSProperties}
      onKeyDown={move}
    >
      <span className={css.indicator} aria-hidden="true" />
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          tabIndex={option.value === value ? 0 : -1}
          disabled={disabled}
          className={css.segment}
          onClick={() => { onChange(option.value) }}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Modal dialog over the host mask: focus moves into the dialog (to the `data-dialog-autofocus` control when present)
 * and returns to the previously focused element on close; Escape and the mask close it.
 * @param props - open state, title, close handler, portal, body and footer.
 * @returns the portaled dialog while open.
 */
export function Dialog({ open, title, closeLabel, onClose, portal: Portal, children, footer }: {
  readonly open: boolean
  readonly title: string
  readonly closeLabel: string
  readonly onClose: () => void
  readonly portal: Portal
  readonly children?: ReactNode
  readonly footer?: ReactNode
}) {
  const dialog = useRef<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    if (!open) return undefined
    const previous = dialog.current?.ownerDocument.activeElement
    const target = dialog.current?.querySelector<HTMLElement>('[data-dialog-autofocus]') ?? dialog.current
    target?.focus()
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [open])
  if (!open) return null
  return (
    <Portal>
      <div className={css.dialogRoot} role="presentation" onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
        event.preventDefault()
        event.stopPropagation()
        onClose()
      }}>
        <div className={css.mask} aria-hidden="true" onClick={onClose} />
        <div ref={dialog} className={css.dialog} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
          <div className={css.dialogHeader}>
            <h2 className={css.dialogTitle}>{title}</h2>
            <IconButton label={closeLabel} icon={<CloseGlyph />} onClick={onClose} />
          </div>
          {children !== undefined && <div className={css.dialogBody}>{children}</div>}
          {footer !== undefined && <div className={css.dialogFooter}>{footer}</div>}
        </div>
      </div>
    </Portal>
  )
}

function CloseGlyph() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}
