import { useLayoutEffect, useRef, type RefObject } from 'react'

const SAVE_INTERVAL_MS = 250

/** Keep scroll events scoped to the mounted article; do not persist the initial zero position. */
export function useReaderScroll(
  canvasRef: RefObject<HTMLDivElement | null>,
  documentId: string,
  visible: boolean,
  progress: number,
  onProgress: (value: number) => void
) {
  const state = useRef({ progress, onProgress })
  useLayoutEffect(() => { state.current = { progress, onProgress } }, [progress, onProgress])

  useLayoutEffect(() => {
    const node = canvasRef.current
    if (!visible || !node) return
    let restoring = true
    let pending: number | undefined
    let timer: number | undefined
    let restoreFrame: number | undefined
    const restoreTimer = window.setTimeout(() => {
      const range = Math.max(0, node.scrollHeight - node.clientHeight)
      const top = range * state.current.progress / 100
      if (typeof node.scrollTo === 'function') node.scrollTo({ top, behavior: 'instant' })
      else node.scrollTop = top
      // Layout and the queued scroll event can land in different frames.
      restoreFrame = requestAnimationFrame(() => {
        restoreFrame = requestAnimationFrame(() => { restoring = false })
      })
    }, 0)

    const flush = () => {
      window.clearTimeout(timer)
      timer = undefined
      const value = pending
      pending = undefined
      if (value !== undefined && value !== state.current.progress) state.current.onProgress(value)
    }
    const onScroll = () => {
      const range = node.scrollHeight - node.clientHeight
      if (restoring || range <= 0) return
      pending = Math.max(0, Math.min(100, Math.round(node.scrollTop * 100 / range)))
      if (pending === 100) flush()
      else if (timer === undefined) timer = window.setTimeout(flush, SAVE_INTERVAL_MS)
    }
    node.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      window.clearTimeout(restoreTimer)
      if (restoreFrame !== undefined) cancelAnimationFrame(restoreFrame)
      node.removeEventListener('scroll', onScroll)
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flush)
      flush()
    }
  }, [canvasRef, documentId, visible])
}
