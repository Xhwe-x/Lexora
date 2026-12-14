import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { registerOverlay, useOverlayContainer } from './glassOverlay'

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
  const container = useOverlayContainer()

  useEffect(() => { closeRef.current = onClose }, [onClose])

  useEffect(() => {
    if (!open || !container) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const releaseOverlay = registerOverlay(() => closeRef.current(), { scrollLock: true })
    const dialog = dialogRef.current
    const focusTimer = window.setTimeout(() => {
      if (!releaseOverlay.isTop()) return
      const first = dialog ? focusableElements(dialog)[0] : undefined
      ;(initialFocusRef?.current ?? first ?? dialog)?.focus()
    }, 0)
    const onKeyDown = (event: KeyboardEvent) => {
      if (!releaseOverlay.isTop() || event.defaultPrevented || event.key !== 'Tab' || !dialog || event.isComposing) return
      const active = document.activeElement
      const focusable = focusableElements(dialog)
      if (!focusable.length) {
        event.preventDefault()
        dialog.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && (active === first || active === dialog || !dialog.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || active === dialog || !dialog.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      releaseOverlay()
      window.setTimeout(() => {
        const target = triggerRef?.current ?? previousFocus
        if (target?.isConnected && (document.activeElement === document.body || document.activeElement === container)) {
          target.focus({ preventScroll: true })
        }
      }, 0)
    }
  }, [container, dialogRef, initialFocusRef, open, triggerRef])

  if (!open || !container) return null
  const hasDrawer = Boolean(container.querySelector('.appNavigationBackdrop, .immersivePanelBackdrop'))
  const nested = !backdropClassName.split(/\s+/).includes('appNavigationBackdrop') && hasDrawer
  return createPortal(<div className={`${backdropClassName}${nested ? ' dialogAboveDrawer' : ''}`} onMouseDown={event => backdropClosable && event.target === event.currentTarget && closeRef.current()}>
    <section ref={dialogRef} style={style} className={`modalDialog glass glassModal ${className}`.trim()} role="dialog" aria-modal="true" aria-label={ariaLabel} aria-labelledby={labelledBy} tabIndex={-1}>{children}</section>
  </div>, container)
}
