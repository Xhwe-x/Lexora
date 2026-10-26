import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { acquireGlassOverlay } from './glassOverlay'

type ModalProps = {
  open: boolean
  onClose: () => void
  children: ReactNode
  ariaLabel?: string
  labelledBy?: string
  triggerRef?: RefObject<HTMLElement | null>
  dialogRef?: RefObject<HTMLElement | null>
  initialFocusRef?: RefObject<HTMLElement | null>
  className?: string
  style?: CSSProperties
  backdropClassName?: string
  backdropClosable?: boolean
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary:not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])'

function focusableElements(dialog: HTMLElement) {
  return [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(element => {
    if (element.closest('[hidden], [inert]')) return false
    let details = element.closest('details')
    while (details) {
      if (!details.open && !details.querySelector(':scope > summary')?.contains(element)) return false
      details = details.parentElement?.closest('details') ?? null
    }
    return true
  })
}

export function Modal({ open, onClose, children, ariaLabel, labelledBy, triggerRef, dialogRef: forwardedDialogRef, initialFocusRef, className = '', style, backdropClassName = 'modalBackdrop', backdropClosable = true }: ModalProps) {
  const localDialogRef = useRef<HTMLElement>(null)
  const dialogRef = forwardedDialogRef ?? localDialogRef
  const closeRef = useRef(onClose)
  const wasOpenRef = useRef(false)

  useEffect(() => { closeRef.current = onClose }, [onClose])

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false
        window.setTimeout(() => triggerRef?.current?.focus(), 0)
      }
      return
    }

    wasOpenRef.current = true
    const releaseOverlay = acquireGlassOverlay()
    const dialog = dialogRef.current
    const focusTimer = window.setTimeout(() => {
      const first = dialog ? focusableElements(dialog)[0] : undefined
      ;(initialFocusRef?.current ?? first ?? dialog)?.focus()
    }, 0)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRef.current()
        return
      }
      if (event.key !== 'Tab' || !dialog) return
      const focusable = focusableElements(dialog)
      if (!focusable.length) {
        event.preventDefault()
        dialog.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      releaseOverlay()
    }
  }, [initialFocusRef, open, triggerRef])

  if (!open) return null
  return <div className={backdropClassName} onMouseDown={event => backdropClosable && event.target === event.currentTarget && closeRef.current()}>
    <section ref={dialogRef} style={style} className={`modalDialog glass glassModal ${className}`.trim()} role="dialog" aria-modal="true" aria-label={ariaLabel} aria-labelledby={labelledBy} tabIndex={-1}>{children}</section>
  </div>
}
