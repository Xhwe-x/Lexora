import { render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { PageLoadBoundary, PageLoadingFallback } from './PageLoadBoundary'

afterEach(() => vi.restoreAllMocks())

test('loading fallback exposes a polite, implementation-free status', () => {
  render(<PageLoadingFallback />)

  const status = screen.getByRole('status')
  expect(status.getAttribute('aria-live')).toBe('polite')
  expect(status.textContent).toContain('正在加载页面…')
  expect(status.textContent).not.toContain('chunk')
})

test('load boundary turns a page import failure into a recoverable alert', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  function BrokenPage(): never {
    throw new Error('simulated import failure')
  }

  render(<PageLoadBoundary><BrokenPage /></PageLoadBoundary>)

  const alert = screen.getByRole('alert')
  expect(alert.textContent).toContain('页面暂时无法加载')
  expect(alert.textContent).toContain('已保存的学习进度不会被清除')
  expect(screen.getByRole('button', { name: '重新加载页面' })).toBeTruthy()
})
