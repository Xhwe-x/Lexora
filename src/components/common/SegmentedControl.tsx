import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

export type SegmentedControlItem<T extends string> = {
  value: T
  label: string
  disabled?: boolean
}

type SegmentedControlProps<T extends string> = {
  items: ReadonlyArray<SegmentedControlItem<T>>
  value: T
  onChange: (value: T) => void
  ariaLabel: string
  className?: string
}

/** A controlled, keyboard-operable segmented control with a measured shared indicator. */
export function SegmentedControl<T extends string>({ items, value, onChange, ariaLabel, className = '' }: SegmentedControlProps<T>) {
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRefs = useRef(new Map<T, HTMLButtonElement>())
  const [indicator, setIndicator] = useState({ left: 0, top: 0, width: 0, height: 0, ready: false })

  const updateIndicator = useCallback(() => {
    const root = rootRef.current
    const active = buttonRefs.current.get(value)
    if (!root || !active) return
    const rootBox = root.getBoundingClientRect()
    const activeBox = active.getBoundingClientRect()
    setIndicator({
      left: activeBox.left - rootBox.left,
      top: activeBox.top - rootBox.top,
      width: activeBox.width,
      height: activeBox.height,
      ready: true
    })
  }, [value])

  useLayoutEffect(() => { updateIndicator() }, [items, updateIndicator])

  useEffect(() => {
    const root = rootRef.current
    const active = buttonRefs.current.get(value)
    if (!root) return
    const onResize = () => updateIndicator()
    window.addEventListener('resize', onResize)
    if (typeof ResizeObserver === 'undefined') return () => window.removeEventListener('resize', onResize)
    const observer = new ResizeObserver(updateIndicator)
    observer.observe(root)
    if (active) observer.observe(active)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [updateIndicator, value])

  const activateAndFocus = (next: SegmentedControlItem<T>) => {
    onChange(next.value)
    requestAnimationFrame(() => buttonRefs.current.get(next.value)?.focus())
  }

  const moveFocus = (current: T, direction: 1 | -1) => {
    const enabled = items.filter(item => !item.disabled)
    const index = enabled.findIndex(item => item.value === current)
    const next = enabled[(index + direction + enabled.length) % enabled.length]
    if (!next) return
    activateAndFocus(next)
  }

  return <div ref={rootRef} className={`segmentedControl ${className}`.trim()} role="radiogroup" aria-label={ariaLabel}>
    <span className="segmentedControlIndicator" aria-hidden="true" style={{ width: indicator.width, height: indicator.height, transform: `translate3d(${indicator.left}px, ${indicator.top}px, 0)`, opacity: indicator.ready ? 1 : 0 }}/>
    {items.map(item => <button
      key={item.value}
      ref={node => { if (node) buttonRefs.current.set(item.value, node); else buttonRefs.current.delete(item.value) }}
      className={item.value === value ? 'active' : ''}
      type="button"
      disabled={item.disabled}
      tabIndex={item.value === value ? 0 : -1}
      role="radio"
      aria-checked={item.value === value}
      onClick={() => onChange(item.value)}
      onKeyDown={event => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); moveFocus(item.value, 1) }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); moveFocus(item.value, -1) }
        if (event.key === 'Home') { event.preventDefault(); const first = items.find(option => !option.disabled); if (first) activateAndFocus(first) }
        if (event.key === 'End') { event.preventDefault(); const last = [...items].reverse().find(option => !option.disabled); if (last) activateAndFocus(last) }
      }}
    >{item.label}</button>)}
  </div>
}
