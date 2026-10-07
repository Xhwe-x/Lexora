import { createRef } from 'react'
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CollapsedPageTitle } from './CollapsedPageTitle'

class TestIntersectionObserver implements IntersectionObserver {
  static instances: TestIntersectionObserver[] = []
  readonly root = null
  readonly rootMargin = ''
  readonly thresholds = [0]
  readonly observe = vi.fn()
  readonly unobserve = vi.fn()
  readonly disconnect = vi.fn()
  readonly takeRecords = vi.fn(() => [])
  constructor(private readonly callback: IntersectionObserverCallback) {
    TestIntersectionObserver.instances.push(this)
  }
  trigger(isIntersecting: boolean) {
    this.callback([{ isIntersecting } as IntersectionObserverEntry], this)
  }
}

const originalIntersectionObserver = window.IntersectionObserver

beforeEach(() => {
  TestIntersectionObserver.instances = []
  Object.defineProperty(window, 'IntersectionObserver', { configurable: true, value: TestIntersectionObserver })
})

afterEach(() => {
  Object.defineProperty(window, 'IntersectionObserver', { configurable: true, value: originalIntersectionObserver })
})

test('keeps one semantic h1 and toggles only the aria-hidden visual title', () => {
  const headingRef = createRef<HTMLHeadingElement>()
  const { unmount } = render(<><h1 ref={headingRef}>练习</h1><CollapsedPageTitle title="练习" headingRef={headingRef}/></>)
  const visualTitle = document.querySelector('.collapsedPageTitle') as HTMLElement

  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(visualTitle.getAttribute('aria-hidden')).toBe('true')
  expect(visualTitle.classList.contains('is-visible')).toBe(false)
  expect(TestIntersectionObserver.instances).toHaveLength(1)
  expect(TestIntersectionObserver.instances[0].observe).toHaveBeenCalledWith(headingRef.current)

  act(() => { TestIntersectionObserver.instances[0].trigger(false) })
  expect(visualTitle.classList.contains('is-visible')).toBe(true)
  act(() => { TestIntersectionObserver.instances[0].trigger(true) })
  expect(visualTitle.classList.contains('is-visible')).toBe(false)

  unmount()
  expect(TestIntersectionObserver.instances[0].disconnect).toHaveBeenCalledTimes(1)
})

test('renders safely when IntersectionObserver is unavailable', () => {
  Object.defineProperty(window, 'IntersectionObserver', { configurable: true, value: undefined })
  const headingRef = createRef<HTMLHeadingElement>()

  render(<><h1 ref={headingRef}>我的学习</h1><CollapsedPageTitle title="我的学习" headingRef={headingRef}/></>)

  const visualTitle = document.querySelector('.collapsedPageTitle') as HTMLElement
  expect(visualTitle.getAttribute('aria-hidden')).toBe('true')
  expect(visualTitle.classList.contains('is-visible')).toBe(false)
})
