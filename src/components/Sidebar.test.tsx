import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Sidebar, type Page } from './Sidebar'

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

beforeEach(() => vi.stubGlobal('ResizeObserver', ResizeObserverStub))
afterEach(() => vi.unstubAllGlobals())

test('sidebar exposes named navigation controls and marks only the current page', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<Sidebar page="home" onChange={onChange} />)

  const navigation = screen.getByRole('navigation', { name: '主要导航' })
  const home = screen.getByRole('button', { name: '今日' })
  const reader = screen.getByRole('button', { name: '阅读' })
  expect(navigation.contains(home)).toBe(true)
  expect(home.getAttribute('aria-current')).toBe('page')
  expect(reader.hasAttribute('aria-current')).toBe(false)
  expect(home.getAttribute('title')).toBe('今日')
  expect(reader.getAttribute('title')).toBe('阅读')

  const indicator = navigation.querySelector('.sidebarNavIndicator')
  expect(indicator?.getAttribute('aria-hidden')).toBe('true')
  expect(indicator?.classList.contains('navLiquidIndicator')).toBe(true)
  expect(screen.queryByRole('button', { name: /搜索|通知|统计/ })).toBeNull()

  await user.click(reader)
  expect(onChange).toHaveBeenCalledWith('reader' satisfies Page)
})

test('sidebar navigation is keyboard operable and preserves accessible names', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<Sidebar page="words" onChange={onChange} />)

  const review = screen.getByRole('button', { name: '复习' })
  review.focus()
  await user.keyboard('{Enter}')
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith('review' satisfies Page)
})
