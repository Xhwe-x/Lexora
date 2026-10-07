import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { useState } from 'react'
import { CountStepper } from './CountStepper'

function Harness({ initial = 10, onChange = vi.fn() }: { initial?: number; onChange?: ReturnType<typeof vi.fn> }) {
  const [value, setValue] = useState(initial)
  return <CountStepper ariaLabel="练习数量" value={value} values={[5, 10, 20]} onChange={next => { onChange(next); setValue(next) }}/>
}

test('CountStepper changes once per click and disables both bounds', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<Harness onChange={onChange}/>)
  const decrease = screen.getByRole('button', { name: '减少练习数量' })
  const increase = screen.getByRole('button', { name: '增加练习数量' })

  await user.click(decrease)
  expect(screen.getByRole('group', { name: '练习数量' }).querySelector('output')?.textContent).toBe('5')
  expect(onChange).toHaveBeenCalledTimes(1)
  expect((decrease as HTMLButtonElement).disabled).toBe(true)
  await user.click(increase)
  expect(screen.getByRole('group', { name: '练习数量' }).querySelector('output')?.textContent).toBe('10')
  await user.click(increase)
  expect(screen.getByRole('group', { name: '练习数量' }).querySelector('output')?.textContent).toBe('20')
  expect((increase as HTMLButtonElement).disabled).toBe(true)
})

test('CountStepper ignores the release click after a held increment', () => {
  vi.useFakeTimers()
  try {
    const onChange = vi.fn()
    render(<Harness initial={5} onChange={onChange}/>)
    const increase = screen.getByRole('button', { name: '增加练习数量' })

    fireEvent.pointerDown(increase)
    act(() => { vi.advanceTimersByTime(360) })
    act(() => { vi.advanceTimersByTime(120) })
    fireEvent.pointerUp(increase)
    fireEvent.click(increase)

    expect(screen.getByRole('group', { name: '练习数量' }).querySelector('output')?.textContent).toBe('20')
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange.mock.calls.map(([value]) => value)).toEqual([10, 20])
  } finally {
    vi.useRealTimers()
  }
})

test('CountStepper stops a pending hold after an outside pointerup and keeps the next click', () => {
  vi.useFakeTimers()
  try {
    const onChange = vi.fn()
    render(<Harness initial={5} onChange={onChange}/>)
    const increase = screen.getByRole('button', { name: '增加练习数量' })

    fireEvent.pointerDown(increase, { pointerId: 11 })
    fireEvent.pointerUp(window, { pointerId: 11 })
    act(() => { vi.advanceTimersByTime(1000) })

    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(increase)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith(10)
  } finally {
    vi.useRealTimers()
  }
})

test('CountStepper stops repeats on window blur without adding a later change', () => {
  vi.useFakeTimers()
  try {
    const onChange = vi.fn()
    render(<Harness initial={5} onChange={onChange}/>)
    const increase = screen.getByRole('button', { name: '增加练习数量' })

    fireEvent.pointerDown(increase, { pointerId: 12 })
    act(() => { vi.advanceTimersByTime(360) })
    expect(onChange).toHaveBeenCalledTimes(1)
    fireEvent.blur(window)
    act(() => { vi.advanceTimersByTime(1000) })

    expect(onChange).toHaveBeenCalledTimes(1)
    fireEvent.click(increase)
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenLastCalledWith(20)
  } finally {
    vi.useRealTimers()
  }
})

test('CountStepper clears a pending hold on unmount and the next keyboard activation is not swallowed', () => {
  vi.useFakeTimers()
  try {
    const onChange = vi.fn()
    const { unmount } = render(<Harness initial={5} onChange={onChange}/>)
    const increase = screen.getByRole('button', { name: '增加练习数量' })

    fireEvent.pointerDown(increase, { pointerId: 13 })
    unmount()
    act(() => { vi.advanceTimersByTime(1000) })
    expect(onChange).not.toHaveBeenCalled()

    render(<Harness initial={5} onChange={onChange}/>)
    const remountedIncrease = screen.getByRole('button', { name: '增加练习数量' })
    remountedIncrease.focus()
    fireEvent.keyDown(remountedIncrease, { key: 'Enter' })
    fireEvent.click(remountedIncrease)

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith(10)
  } finally {
    vi.useRealTimers()
  }
})

test('CountStepper does not let a missed held-button click swallow the next keyboard click on the other button', () => {
  vi.useFakeTimers()
  try {
    const onChange = vi.fn()
    render(<Harness initial={5} onChange={onChange}/>)
    const increase = screen.getByRole('button', { name: '增加练习数量' })
    const decrease = screen.getByRole('button', { name: '减少练习数量' })

    fireEvent.pointerDown(increase, { pointerId: 14 })
    act(() => { vi.advanceTimersByTime(360) })
    act(() => { vi.advanceTimersByTime(120) })
    expect(screen.getByRole('group', { name: '练习数量' }).querySelector('output')?.textContent).toBe('20')
    expect((increase as HTMLButtonElement).disabled).toBe(true)
    fireEvent.pointerUp(increase, { pointerId: 14 })

    // A browser may omit the release click; keyboard activation still emits a click.
    fireEvent.click(decrease, { detail: 0 })

    expect(onChange.mock.calls.map(([value]) => value)).toEqual([10, 20, 10])
  } finally {
    vi.useRealTimers()
  }
})
