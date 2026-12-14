import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { registerOverlay, useOverlayContainer } from './glassOverlay'

export type GlassSelectOption = { value: string; label: string }

type GlassSelectProps = {
  label: string
  id?: string
  value: string
  options: GlassSelectOption[]
  onChange: (value: string) => void
  className?: string
  disabled?: boolean
}

type PopoverPosition = { left: number; top: number; width: number; maxHeight: number; placement: 'top' | 'bottom' }

const PANEL_GAP = 7

export function GlassSelect({ label, id, value, options, onChange, className = '', disabled = false }: GlassSelectProps) {
  const container = useOverlayContainer()
  const generatedId = useId().replace(/:/g, '')
  const listboxId = `${id ?? `glass-select-${generatedId}`}-listbox`
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const restoreFocusRef = useRef(false)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, options.findIndex(option => option.value === value)))
  const [position, setPosition] = useState<PopoverPosition | null>(null)
  const [portalTheme, setPortalTheme] = useState<CSSProperties>({})
  const selectedIndex = Math.max(0, options.findIndex(option => option.value === value))
  const selectedOption = options[selectedIndex] ?? options[0]

  const updatePosition = () => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const estimatedHeight = Math.min(300, options.length * 44 + Math.max(0, options.length - 1) * 2 + 14)
    const availableBelow = window.innerHeight - rect.bottom
    const placement = availableBelow < estimatedHeight + PANEL_GAP && rect.top > availableBelow ? 'top' : 'bottom'
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth
    const width = Math.min(Math.max(rect.width, 176), viewportWidth - 16)
    const availableHeight = (placement === 'bottom' ? availableBelow : rect.top) - PANEL_GAP - 8
    setPosition({
      left: Math.max(8, Math.min(rect.left, viewportWidth - width - 8)),
      top: placement === 'bottom' ? rect.bottom + PANEL_GAP : Math.max(8, rect.top - PANEL_GAP),
      width,
      maxHeight: Math.max(44, Math.min(300, availableHeight)),
      placement
    })
    const styles = getComputedStyle(trigger)
    setPortalTheme({
      '--glass-select-accent': styles.getPropertyValue('--page-accent').trim(),
      '--glass-select-accent-soft': styles.getPropertyValue('--page-accent-soft').trim(),
      '--glass-select-accent-faint': styles.getPropertyValue('--page-accent-faint').trim(),
      '--glass-select-ink': styles.getPropertyValue('--ink').trim(),
      '--glass-select-muted': styles.getPropertyValue('--ink-muted').trim(),
      '--glass-select-surface': styles.getPropertyValue('--glass-level-c-bg').trim(),
      '--glass-select-border': styles.getPropertyValue('--glass-level-c-border').trim(),
      '--glass-select-highlight': styles.getPropertyValue('--glass-highlight').trim()
    } as CSSProperties)
  }

  const close = (restoreFocus = false) => {
    restoreFocusRef.current = restoreFocus
    setOpen(false)
  }

  const openListbox = (index = selectedIndex) => {
    if (disabled || options.length === 0) return
    setActiveIndex(index)
    setPosition(null)
    setOpen(true)
  }

  const selectIndex = (index: number) => {
    const option = options[index]
    if (!option) return
    onChange(option.value)
    setActiveIndex(index)
    close(true)
  }

  const moveActive = (nextIndex: number) => setActiveIndex(Math.max(0, Math.min(options.length - 1, nextIndex)))

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Tab' && open) {
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      openListbox(event.key === 'ArrowDown' ? Math.min(options.length - 1, selectedIndex + 1) : Math.max(0, selectedIndex - 1))
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (open) close()
      else openListbox()
    }
  }

  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'ArrowDown') { event.preventDefault(); moveActive(activeIndex + 1); return }
    if (event.key === 'ArrowUp') { event.preventDefault(); moveActive(activeIndex - 1); return }
    if (event.key === 'Home') { event.preventDefault(); moveActive(0); return }
    if (event.key === 'End') { event.preventDefault(); moveActive(options.length - 1); return }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectIndex(activeIndex); return }
    if (event.key === 'Escape') {
      /* A select inside a Modal owns its first Escape. Letting this bubble
         would close both controls and violate the expected dismissal order. */
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    if (event.key === 'Tab') {
      /* The portal is not part of the trigger's DOM order. Collapse it before
         focus leaves the control so no detached popup remains visible. */
      event.preventDefault()
      event.stopPropagation()
      close(true)
    }
  }

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
    const refresh = () => updatePosition()
    window.addEventListener('resize', refresh)
    window.addEventListener('scroll', refresh, true)
    return () => {
      window.removeEventListener('resize', refresh)
      window.removeEventListener('scroll', refresh, true)
    }
  }, [open])

  const mounted = open && position !== null
  useLayoutEffect(() => {
    if (mounted) listRef.current?.focus({ preventScroll: true })
    else if (restoreFocusRef.current) {
      restoreFocusRef.current = false
      triggerRef.current?.focus({ preventScroll: true })
    }
  }, [mounted])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || listRef.current?.contains(target)) return
      const parentBackdrop = rootRef.current?.closest('[role="dialog"][aria-modal="true"]')?.parentElement
      if (parentBackdrop === target) {
        // Consume this one gesture before its compatibility mouse event can dismiss the parent too.
        event.preventDefault()
        event.stopPropagation()
        close(true)
        return
      }
      close()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [open])

  useEffect(() => {
    if (!open) return
    return registerOverlay(() => close(true))
  }, [open])

  useEffect(() => { if (!open) setActiveIndex(selectedIndex) }, [open, selectedIndex])

  useEffect(() => {
    if (!open) return
    const option = document.getElementById(`${listboxId}-option-${activeIndex}`)
    option?.scrollIntoView?.({ block: 'nearest' })
  }, [activeIndex, listboxId, open])

  const popover = open && position && container ? createPortal(
    <div
      ref={listRef}
      id={listboxId}
      className={`glass glassSelectPopover glassSelectPopover--${position.placement}`}
      role="listbox"
      tabIndex={-1}
      aria-label={label}
      aria-activedescendant={`${listboxId}-option-${activeIndex}`}
      onKeyDown={onListKeyDown}
      style={{ ...portalTheme, left: position.left, top: position.top, width: position.width, maxHeight: position.maxHeight }}
    >
      {options.map((option, index) => {
        const selected = option.value === value
        return <button
          key={option.value}
          id={`${listboxId}-option-${index}`}
          className={`glassSelectOption${selected ? ' selected' : ''}${activeIndex === index ? ' active' : ''}`}
          type="button"
          tabIndex={-1}
          role="option"
          aria-selected={selected}
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => selectIndex(index)}
        >
          <span>{option.label}</span>{selected && <Check size={16} aria-hidden="true" />}
        </button>
      })}
    </div>,
    container
  ) : null

  return <div ref={rootRef} className={`glassSelect ${className}`.trim()}>
    <span className="srOnly">{label}</span>
    <button
      ref={triggerRef}
      id={id}
      className="glassSelectTrigger"
      type="button"
      aria-label={label}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={listboxId}
      aria-description={`当前选择：${selectedOption?.label ?? ''}`}
      aria-disabled={disabled || options.length === 0 || undefined}
      disabled={disabled || options.length === 0}
      onClick={() => { if (open) close(); else openListbox() }}
      onKeyDown={onTriggerKeyDown}
    >
      <span>{selectedOption?.label}</span><ChevronDown className={open ? 'open' : ''} size={17} aria-hidden="true" />
    </button>
    {popover}
  </div>
}
