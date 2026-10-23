import { vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// jsdom omits AnimationEvent. Install the smallest DOM-compatible constructor
// before ReactDOM is imported so onAnimationEnd remains testable through real
// animationend propagation; production browsers provide their own constructor.
vi.hoisted(() => {
  const BaseEvent = typeof window !== 'undefined' ? window.Event : undefined
  if (BaseEvent && typeof (window as Window & { AnimationEvent?: unknown }).AnimationEvent === 'undefined') {
    class TestAnimationEvent extends BaseEvent {
      readonly animationName: string
      constructor(type: string, init: EventInit & { animationName?: string } = {}) {
        super(type, init)
        this.animationName = init.animationName ?? ''
      }
    }
    Object.defineProperty(window, 'AnimationEvent', { configurable: true, value: TestAnimationEvent })
    Object.defineProperty(globalThis, 'AnimationEvent', { configurable: true, value: TestAnimationEvent })
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false
      })
    })
  }
})

afterEach(() => cleanup())
