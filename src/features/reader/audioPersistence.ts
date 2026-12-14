export function shouldPersistAudio(lastPersistedAt: number | null, now: number) {
  return lastPersistedAt === null || now - lastPersistedAt >= 1_000
}

/** Apply the same desktop privacy gate to both the player and the progress UI. */
export function canPlayReaderAudio(url: string | undefined, desktop: boolean): url is string {
  if (!url?.trim()) return false
  if (!desktop) return true
  try {
    const audio = new URL(url, window.location.href)
    return audio.protocol === 'blob:' || audio.protocol === 'data:' || audio.origin === window.location.origin
  } catch {
    return false
  }
}
