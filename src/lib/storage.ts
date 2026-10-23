type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
export { todayKey } from './calendar.ts'

function getStorage(storage?: StorageLike) {
  return storage ?? window.localStorage
}

export function loadJson<T>(key: string, fallback: T, storage?: StorageLike): T {
  try {
    const raw = getStorage(storage).getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function loadMigratedJson<T>(key: string, legacyKey: string, fallback: T, storage?: StorageLike): T {
  try {
    const target = getStorage(storage)
    const current = target.getItem(key)
    if (current) return JSON.parse(current) as T
    const legacy = target.getItem(legacyKey)
    if (!legacy) return fallback
    const parsed = JSON.parse(legacy) as T
    target.setItem(key, JSON.stringify(parsed))
    return parsed
  } catch {
    return fallback
  }
}

export function saveJson<T>(key: string, value: T, storage?: StorageLike) {
  try {
    getStorage(storage).setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
