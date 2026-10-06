import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, afterEach, expect, test, vi } from 'vitest'
import { SegmentedControl } from './SegmentedControl'

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

function Harness() {
  const [value, setValue] = useState<'all' | 'daily' | 'exam'>('all')
  return <>
    <SegmentedControl
      ariaLabel="内容方向"
      value={value}
      onChange={setValue}
      items={[
        { value: 'all', label: '全部' },
        { value: 'daily', label: '日常' },
        { value: 'exam', label: '考试' }
      ]}
    />
    <output aria-label="当前方向">{value}</output>
  </>
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 0 })
})

afterEach(() => vi.unstubAllGlobals())

test('segmented control exposes radio selection and updates its controlled value', async () => {
  const user = userEvent.setup()
  render(<Harness />)

  const group = screen.getByRole('radiogroup', { name: '内容方向' })
  const all = screen.getByRole('radio', { name: '全部' })
  const daily = screen.getByRole('radio', { name: '日常' })
  expect(group.contains(all)).toBe(true)
  expect(group.querySelector('.segmentedControlIndicator')?.getAttribute('aria-hidden')).toBe('true')
  expect(all.getAttribute('aria-checked')).toBe('true')
  expect(daily.getAttribute('aria-checked')).toBe('false')

  await user.click(daily)
  expect(screen.getByLabelText('当前方向').textContent).toBe('daily')
  expect(daily.getAttribute('aria-checked')).toBe('true')
  expect(all.getAttribute('aria-checked')).toBe('false')
})

test('arrow keys move to the next enabled option and keep focus on the selected item', async () => {
  const user = userEvent.setup()
  render(<Harness />)

  const all = screen.getByRole('radio', { name: '全部' })
  const daily = screen.getByRole('radio', { name: '日常' })
  const exam = screen.getByRole('radio', { name: '考试' })
  all.focus()
  await user.keyboard('{ArrowRight}')
  expect(screen.getByLabelText('当前方向').textContent).toBe('daily')
  expect(document.activeElement).toBe(daily)
  await user.keyboard('{ArrowRight}')
  expect(screen.getByLabelText('当前方向').textContent).toBe('exam')
  expect(document.activeElement).toBe(exam)
  await user.keyboard('{ArrowLeft}')
  expect(screen.getByLabelText('当前方向').textContent).toBe('daily')
  expect(document.activeElement).toBe(daily)
})

test('segmented control remains usable when ResizeObserver is unavailable', () => {
  vi.stubGlobal('ResizeObserver', undefined)
  expect(() => render(<Harness />)).not.toThrow()
  expect(screen.getByRole('radio', { name: '全部' }).getAttribute('aria-checked')).toBe('true')
})

test('Home and End activate and focus the first and last enabled options', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const all = screen.getByRole('radio', { name: '全部' })
  const exam = screen.getByRole('radio', { name: '考试' })
  const daily = screen.getByRole('radio', { name: '日常' })

  daily.focus()
  await user.keyboard('{Home}')
  expect(document.activeElement).toBe(all)
  expect(screen.getByLabelText('当前方向').textContent).toBe('all')

  await user.keyboard('{End}')
  expect(document.activeElement).toBe(exam)
  expect(screen.getByLabelText('当前方向').textContent).toBe('exam')
})

test('arrow keys skip disabled options while preserving radio focus semantics', async () => {
  const user = userEvent.setup()
  function DisabledHarness() {
    const [value, setValue] = useState<'all' | 'daily' | 'exam'>('all')
    return <SegmentedControl ariaLabel="内容方向" value={value} onChange={setValue} items={[{ value: 'all', label: '全部' }, { value: 'daily', label: '日常', disabled: true }, { value: 'exam', label: '考试' }]}/>
  }
  render(<DisabledHarness />)

  const all = screen.getByRole('radio', { name: '全部' })
  const daily = screen.getByRole('radio', { name: '日常' })
  const exam = screen.getByRole('radio', { name: '考试' })
  expect((daily as HTMLButtonElement).disabled).toBe(true)
  all.focus()
  await user.keyboard('{ArrowRight}')
  expect(document.activeElement).toBe(exam)
  expect(exam.getAttribute('aria-checked')).toBe('true')
})
