import { useEffect, useRef } from 'react'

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
  const ignoreNextClick = useRef(false)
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

  useEffect(() => clearHold, [])

  const step = (direction: -1 | 1) => {
    const index = valuesRef.current.indexOf(valueRef.current)
    const next = valuesRef.current[index + direction]
    if (next !== undefined) onChangeRef.current(next)
  }

  const startHold = (direction: -1 | 1) => {
    held.current = false
    clearHold()
    holdTimer.current = window.setTimeout(() => {
      held.current = true
      step(direction)
      repeatTimer.current = window.setInterval(() => step(direction), HOLD_INTERVAL)
    }, HOLD_DELAY)
  }

  const stopHold = () => {
    if (held.current) ignoreNextClick.current = true
    clearHold()
  }

  const onButtonClick = (direction: -1 | 1) => {
    if (ignoreNextClick.current) {
      ignoreNextClick.current = false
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
    onPointerDown: () => { if (!disabled) startHold(direction) },
    onPointerUp: stopHold,
    onPointerCancel: stopHold,
    onClick: () => onButtonClick(direction),
    children: glyph
  })

  return <div className="countStepper" role="group" aria-label={ariaLabel}>
    <button {...controls(-1, previousDisabled, '减少练习数量', '−')}/>
    <output aria-live="polite">{value}</output>
    <button {...controls(1, nextDisabled, '增加练习数量', '＋')}/>
  </div>
}
