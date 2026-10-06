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
