let activeOverlays = 0

/** Keeps background glass solid while any portal or modal control layer is open. */
export function acquireGlassOverlay() {
  activeOverlays += 1
  document.documentElement.dataset.glassOverlay = 'true'
  return () => {
    activeOverlays = Math.max(0, activeOverlays - 1)
    if (activeOverlays === 0) delete document.documentElement.dataset.glassOverlay
  }
}
