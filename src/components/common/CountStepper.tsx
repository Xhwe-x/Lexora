import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

type CountStepperProps = {
  value: number
  values: readonly number[]
  onChange: (value: number) => void
  ariaLabel: string
}

const HOLD_DELAY = 360
const HOLD_INTERVAL = 120

/** A discrete, press-and-hold stepper. It never accepts an arbitrary numeric value. */
export function CountStepper({ value, values, onChange, ariaLabel }: CountStepperProps) {
  const holdTimer = useRef<number | null>(null)
  const repeatTimer = useRef<number | null>(null)
  const held = useRef(false)
  const suppressedClickTarget = useRef<HTMLButtonElement | null>(null)
  const pointerId = useRef<number | null>(null)
  const valueRef = useRef(value)
  const valuesRef = useRef(values)
  const onChangeRef = useRef(onChange)
  valueRef.current = value
  valuesRef.current = values
  onChangeRef.current = onChange

  const clearHold = () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
    if (repeatTimer.current !== null) window.clearInterval(repeatTimer.current)
    holdTimer.current = null
    repeatTimer.current = null
  }

  useEffect(() => {
    const stopOutsideHold = () => {
      if (pointerId.current !== null) {
        pointerId.current = null
        clearHold()
      }
    }
    window.addEventListener('pointerup', stopOutsideHold)
    window.addEventListener('pointercancel', stopOutsideHold)
    window.addEventListener('blur', stopOutsideHold)
    return () => {
      window.removeEventListener('pointerup', stopOutsideHold)
      window.removeEventListener('pointercancel', stopOutsideHold)
      window.removeEventListener('blur', stopOutsideHold)
      clearHold()
    }
  }, [])

  const step = (direction: -1 | 1) => {
    const index = valuesRef.current.indexOf(valueRef.current)
    const next = valuesRef.current[index + direction]
    if (next !== undefined) onChangeRef.current(next)
  }

  const startHold = (event: PointerEvent<HTMLButtonElement>, direction: -1 | 1) => {
    held.current = false
    suppressedClickTarget.current = null
    pointerId.current = event.pointerId
    event.currentTarget.setPointerCapture?.(event.pointerId)
    clearHold()
    holdTimer.current = window.setTimeout(() => {
      held.current = true
      step(direction)
      repeatTimer.current = window.setInterval(() => step(direction), HOLD_INTERVAL)
    }, HOLD_DELAY)
  }

  const stopHold = (releaseTarget: HTMLButtonElement | null = null) => {
    if (held.current && releaseTarget !== null) suppressedClickTarget.current = releaseTarget
    held.current = false
    pointerId.current = null
    clearHold()
  }

  const onButtonClick = (event: MouseEvent<HTMLButtonElement>, direction: -1 | 1) => {
    if (event.detail !== 0 && suppressedClickTarget.current === event.currentTarget) {
      suppressedClickTarget.current = null
      return
    }
    step(direction)
  }

  const index = values.indexOf(value)
  const previousDisabled = index <= 0
  const nextDisabled = index === -1 || index >= values.length - 1

  const controls = (direction: -1 | 1, disabled: boolean, label: string, glyph: string) => ({
    type: 'button' as const,
    disabled,
    'aria-label': label,
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => { if (!disabled) startHold(event, direction) },
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => stopHold(event.currentTarget),
    onPointerCancel: () => stopHold(),
    onLostPointerCapture: () => stopHold(),
    onClick: (event: MouseEvent<HTMLButtonElement>) => onButtonClick(event, direction),
    children: glyph
  })

  return <div className="countStepper" role="group" aria-label={ariaLabel}>
    <button {...controls(-1, previousDisabled, '减少练习数量', '−')}/>
    <output aria-live="polite">{value}</output>
    <button {...controls(1, nextDisabled, '增加练习数量', '＋')}/>
  </div>
}
