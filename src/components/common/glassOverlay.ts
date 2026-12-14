import { useSyncExternalStore } from 'react'

let activeOverlays = 0
let scrollLocks = 0
let previousOverflow = ''
const stack: Array<() => void> = []

/** Keeps background glass solid while any portal or modal control layer is open. */
export function acquireGlassOverlay() {
  activeOverlays += 1
  document.documentElement.dataset.glassOverlay = 'true'
  let released = false
  return () => {
    if (released) return
    released = true
    activeOverlays = Math.max(0, activeOverlays - 1)
    if (activeOverlays === 0) delete document.documentElement.dataset.glassOverlay
  }
}

/** Share the body lock across overlays and immersive practice, regardless of close order. */
export function acquireBodyScrollLock() {
  if (scrollLocks++ === 0) {
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  let released = false
  return () => {
    if (released) return
    released = true
    if (--scrollLocks === 0) document.body.style.overflow = previousOverflow
  }
}

function handleEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return
  const top = stack.at(-1)
  if (!top) return
  event.preventDefault()
  event.stopImmediatePropagation()
  if (!event.repeat) top()
}

/** Only the most recently opened live overlay consumes Escape. */
export function registerOverlay(onEscape: () => void, { scrollLock = false }: { scrollLock?: boolean } = {}) {
  const entry = () => onEscape()
  if (!stack.length) document.addEventListener('keydown', handleEscape)
  stack.push(entry)
  const releaseGlass = acquireGlassOverlay()
  const releaseScrollLock = scrollLock ? acquireBodyScrollLock() : undefined
  const release = () => {
    const index = stack.indexOf(entry)
    if (index < 0) return
    stack.splice(index, 1)
    if (!stack.length) document.removeEventListener('keydown', handleEscape)
    releaseGlass()
    releaseScrollLock?.()
  }
  return Object.assign(release, { isTop: () => stack.at(-1) === entry })
}

const subscribe = (notify: () => void) => {
  document.addEventListener('fullscreenchange', notify)
  return () => document.removeEventListener('fullscreenchange', notify)
}
export function useOverlayContainer() {
  return useSyncExternalStore(subscribe, () => document.fullscreenElement ?? document.body, () => null)
}
