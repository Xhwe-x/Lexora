type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

export type StorageSafetyIssue = 'invalid' | 'unavailable' | 'write-failed'

export type SafeRead<T> = {
  value: T
  raw: string | null
  source: 'current' | 'legacy' | 'missing' | 'unavailable' | 'invalid'
  migration?: { key: string; value: T }
}

type RawEntry = { key: string; raw: string | null }

export type StorageSafety = {
  read<T>(key: string, fallback: T, validate: (value: unknown) => value is T, legacyKey?: string): SafeRead<T>
  isWritePaused: () => boolean
  reportWriteFailure: (key: string) => void
  issues: () => StorageSafetyIssue[]
  rawEntries: () => RawEntry[]
}

function browserStorage(): StorageLike {
  return window.localStorage
}

/** Records unsafe storage reads without writing or changing React state during render. */
export function createStorageSafety(storage?: StorageLike): StorageSafety {
  const issues = new Set<StorageSafetyIssue>()
  const entries = new Map<string, string | null>()
  const target = () => storage ?? browserStorage()
  const readRaw = (key: string) => {
    try {
      const raw = target().getItem(key)
      entries.set(key, raw)
      return { raw, available: true }
    } catch {
      entries.set(key, null)
      issues.add('unavailable')
      return { raw: null, available: false }
    }
  }
  return {
    read<T>(key: string, fallback: T, validate: (value: unknown) => value is T, legacyKey?: string): SafeRead<T> {
      const current = readRaw(key)
      if (!current.available) return { value: fallback, raw: current.raw, source: 'unavailable' }
      if (current.raw !== null) {
        try {
          const value: unknown = JSON.parse(current.raw)
          if (validate(value)) return { value, raw: current.raw, source: 'current' }
        } catch { /* reported below */ }
        issues.add('invalid')
        return { value: fallback, raw: current.raw, source: 'invalid' }
      }
      if (!legacyKey) return { value: fallback, raw: null, source: 'missing' }
      const legacy = readRaw(legacyKey)
      if (!legacy.available) return { value: fallback, raw: legacy.raw, source: 'unavailable' }
      if (legacy.raw === null) return { value: fallback, raw: null, source: 'missing' }
      try {
        const value: unknown = JSON.parse(legacy.raw)
        if (validate(value)) return { value, raw: legacy.raw, source: 'legacy', migration: { key, value } }
      } catch { /* reported below */ }
      issues.add('invalid')
      return { value: fallback, raw: legacy.raw, source: 'invalid' }
    },
    isWritePaused: () => issues.size > 0,
    reportWriteFailure: () => { issues.add('write-failed') },
    issues: () => [...issues],
    rawEntries: () => [...entries].map(([key, raw]) => ({ key, raw }))
  }
}

export function downloadJson(filename: string, value: unknown, options: { compact?: boolean; maxBytes?: number } = {}) {
  const blob = new Blob([JSON.stringify(value, null, options.compact ? undefined : 2)], { type: 'application/json' })
  if (options.maxBytes !== undefined && blob.size > options.maxBytes) throw new RangeError('导出文件超过 10 MiB。')
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
