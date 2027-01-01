/** Form and modal controls only load with a page that uses them. */
import { forwardRef, useLayoutEffect, useRef, type CSSProperties, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'
import { classes, IconButton, type Portal } from './buttons.tsx'
import css from './controls.module.css'
export { Button, IconButton, Tooltip, type Portal } from './buttons.tsx'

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
