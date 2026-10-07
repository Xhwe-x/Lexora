import { act, render } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { useTypingViewport } from './useTypingViewport'

function Harness() {
  useTypingViewport()
  return null
}

test('useTypingViewport writes compact viewport vars, responds to scale, and cleans up listeners', () => {
  const viewport = {
    width: 500,
    height: 480,
    scale: 1,
    offsetTop: 12,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  }
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
  const requestAnimationFrame = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { callback(0); return 1 })
  const cancelAnimationFrame = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
  const { unmount } = render(<Harness />)

  expect(document.documentElement.style.getPropertyValue('--typing-viewport-height')).toBe('480px')
  expect(document.documentElement.style.getPropertyValue('--typing-viewport-offset')).toBe('12px')
  expect(document.documentElement.hasAttribute('data-typing-compact')).toBe(true)

  viewport.scale = 2
  const viewportResize = viewport.addEventListener.mock.calls.find(([event]) => event === 'resize')?.[1] as (() => void) | undefined
  act(() => { viewportResize?.() })
  expect(document.documentElement.style.getPropertyValue('--typing-viewport-height')).toBe(`${window.innerHeight}px`)
  expect(document.documentElement.style.getPropertyValue('--typing-viewport-offset')).toBe('0px')
  expect(document.documentElement.hasAttribute('data-typing-compact')).toBe(false)

  unmount()
  expect(viewport.removeEventListener).toHaveBeenCalledWith('resize', expect.any(Function))
  expect(viewport.removeEventListener).toHaveBeenCalledWith('scroll', expect.any(Function))
  expect(document.documentElement.style.getPropertyValue('--typing-viewport-height')).toBe('')
  expect(document.documentElement.style.getPropertyValue('--typing-viewport-offset')).toBe('')
  expect(document.documentElement.hasAttribute('data-typing-compact')).toBe(false)
  expect(requestAnimationFrame).toHaveBeenCalled()
  expect(cancelAnimationFrame).toHaveBeenCalled()
  requestAnimationFrame.mockRestore()
  cancelAnimationFrame.mockRestore()
})
