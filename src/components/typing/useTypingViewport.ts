import { useEffect } from 'react'

/** Keeps keyboard-constrained practice layouts in normal document flow. */
export function useTypingViewport() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    const root = document.documentElement
    let frame = 0
    const update = () => {
      frame = 0
      const unzoomed = Math.abs(viewport.scale - 1) < .05
      root.style.setProperty('--typing-viewport-height', `${unzoomed ? viewport.height : window.innerHeight}px`)
      root.style.setProperty('--typing-viewport-offset', `${unzoomed ? viewport.offsetTop : 0}px`)
      root.toggleAttribute('data-typing-compact', unzoomed && viewport.width <= 620 && viewport.height <= 520)
    }
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update) }
    update()
    viewport.addEventListener('resize', schedule)
    viewport.addEventListener('scroll', schedule)
    window.addEventListener('resize', schedule)
    return () => {
      window.cancelAnimationFrame(frame)
      viewport.removeEventListener('resize', schedule)
      viewport.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      root.style.removeProperty('--typing-viewport-height')
      root.style.removeProperty('--typing-viewport-offset')
      root.removeAttribute('data-typing-compact')
    }
  }, [])
}
