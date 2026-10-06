export function shouldPersistAudio(lastPersistedAt: number | null, now: number) {
  return lastPersistedAt === null || now - lastPersistedAt >= 1_000
}
